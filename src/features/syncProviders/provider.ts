import type { PlannerItem, PlannerValue } from '@/core/types/plannerSync'
import { addDays, dateKey, isDateKey } from '@/core/utils/dates'
import { randomUUID } from '@/core/utils/uuid'

export type Connection = 'google' | 'microsoft' | 'todoist'
export type Service = 'calendar' | 'googleTasks' | 'microsoft' | 'todoist'
export const providers = {
  calendar: { name: 'Google Calendar', connection: 'google', module: 'calendar' },
  googleTasks: { name: 'Google Tasks', connection: 'google', module: 'tasks' },
  microsoft: { name: 'Microsoft To Do', connection: 'microsoft', module: 'tasks' },
  todoist: { name: 'Todoist', connection: 'todoist', module: 'tasks' },
} as const

export type Request = (
  connection: Connection,
  path: string,
  options?: { method: 'POST' | 'PATCH'; body?: unknown; headers?: Record<string, string> },
) => Promise<unknown>

export interface Source {
  service: Service
  account: string
  id: string
  name: string
}

type Row = Record<string, unknown>
function row(raw: unknown): Row {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Unexpected provider response. Check again.')
  return raw as Row
}
function str(raw: unknown): string {
  return typeof raw === 'string' ? raw : ''
}
function identifier(raw: unknown): string {
  const id = str(raw)
  if (!id || id === '.' || id === '..' || /[\\/]/.test(id) || Array.from(id).some((c) => c.charCodeAt(0) < 32)) {
    throw new Error('Invalid provider ID.')
  }
  return id
}
const pathId = (id: string) => encodeURIComponent(identifier(id))

/** Never follow an arbitrary URL supplied by a remote response. Only take the opaque next query. */
async function pages(request: Request, connection: Connection, path: string, done = false): Promise<Row[]> {
  const seen = new Set<string>()
  const results: Row[] = []
  let next = path
  while (next) {
    if (seen.has(next) || seen.size >= 200) throw new Error('The service did not finish listing items. No partial list was used.')
    seen.add(next)
    const data = row(await request(connection, next))
    const key = connection === 'microsoft' ? 'value' : connection === 'todoist' && !done ? 'results' : 'items'
    // Google omits the items field for some empty lists.
    const values = data[key] ?? (connection === 'google' && data.kind ? [] : null)
    if (!Array.isArray(values)) throw new Error('Unexpected list response. Check again.')
    for (const item of values) results.push(row(item))
    next = ''
    if (connection === 'microsoft') {
      if (data['@odata.nextLink']) {
        const url = new URL(str(data['@odata.nextLink']))
        const collection = path.split('?')[0]
        if (url.origin !== 'https://graph.microsoft.com' || decodeURIComponent(url.pathname) !== decodeURIComponent(collection)) {
          throw new Error('Unexpected Microsoft paging link.')
        }
        next = collection + url.search
      }
    } else {
      const token = str(connection === 'google' ? data.nextPageToken : data.next_cursor)
      if (token) next = path + (path.includes('?') ? '&' : '?') + (connection === 'google' ? 'pageToken=' : 'cursor=') + encodeURIComponent(token)
    }
  }
  return results
}

export async function sources(request: Request, service: Service, account: string): Promise<Source[]> {
  const connection = providers[service].connection
  if (!account) throw new Error('Reconnect this account before syncing.')
  const path = {
    calendar: '/calendar/v3/users/me/calendarList?minAccessRole=writer',
    googleTasks: '/tasks/v1/users/@me/lists?maxResults=100',
    microsoft: '/v1.0/me/todo/lists',
    todoist: '/api/v1/projects',
  }[service]
  return (await pages(request, connection, path))
    .filter((entry) => !entry.deleted && !entry.is_archived && !entry.is_deleted && !entry.is_read_only)
    .map((entry) => ({
      service, account, id: identifier(entry.id),
      name: str(entry.summaryOverride ?? entry.summary ?? entry.title ?? entry.displayName ?? entry.name) || 'Untitled',
    }))
}

function collectionPath({ service, id }: Source) {
  const list = pathId(id)
  return {
    calendar: '/calendar/v3/calendars/' + list + '/events',
    googleTasks: '/tasks/v1/lists/' + list + '/tasks',
    microsoft: '/v1.0/me/todo/lists/' + list + '/tasks',
    todoist: '/api/v1/tasks',
  }[service]
}

function localTime(value: string) {
  const instant = new Date(value)
  if (!Number.isFinite(instant.getTime()) || !/(Z|[+-]\d\d:\d\d)$/.test(value)) return undefined
  return { date: dateKey(instant), time: instant.toTimeString().slice(0, 5) }
}

function eventValue(data: Row): PlannerValue | undefined {
  // Invited/shared events and repeating series require editing semantics MyRoom doesn't model.
  const title = str(data.summary).trim()
  if (!title || data.recurrence || data.recurringEventId || data.status === 'cancelled' || data.locked ||
    data.attendees || data.attendeesOmitted || data.endTimeUnspecified ||
    (data.eventType && data.eventType !== 'default') || !data.start || !data.end) return
  const notes = str(data.description).trim()
  const start = row(data.start)
  const end = row(data.end)
  if (isDateKey(start.date) && isDateKey(end.date) && end.date > start.date) {
    // Google uses exclusive all-day ends. Calendar's last day is inclusive.
    const last = addDays(end.date, -1)
    return { kind: 'event', title, notes, date: start.date, endDate: last === start.date ? undefined : last }
  }
  const from = localTime(str(start.dateTime))
  const to = localTime(str(end.dateTime))
  if (!from || !to || from.date + from.time >= to.date + to.time) return
  return { kind: 'event', title, notes, date: from.date, endDate: from.date === to.date ? undefined : to.date, startTime: from.time, endTime: to.time }
}

function taskValue(data: Row, service: Service): PlannerValue | undefined {
  if (data.deleted || data.is_deleted || data.recurrence || data.assignmentInfo) return
  const title = str(data.title ?? data.content).trim()
  if (!title) return
  let date: string | undefined
  let notes: string
  let done: boolean
  if (service === 'microsoft') {
    if (!['notStarted', 'inProgress', 'completed', 'waitingOnOthers', 'deferred'].includes(str(data.status))) return
    const body = data.body ? row(data.body) : undefined
    if (str(body?.contentType).toLowerCase() === 'html') return
    notes = str(body?.content)
    if (data.dueDateTime) date = str(row(data.dueDateTime).dateTime).slice(0, 10)
    done = data.status === 'completed'
  } else if (service === 'todoist') {
    if (typeof data.checked !== 'boolean') return
    if (data.due) {
      const due = row(data.due)
      if (due.is_recurring || due.datetime) return
      date = str(due.date)
    }
    notes = str(data.description)
    done = data.checked === true
  } else {
    if (data.status !== 'completed' && data.status !== 'needsAction') return
    notes = str(data.notes)
    // Tasks.due is a date even though the wire format is an RFC 3339 timestamp.
    if (data.due) date = str(data.due).slice(0, 10)
    done = data.status === 'completed'
  }
  if (date !== undefined && !isDateKey(date)) return
  return { kind: 'task', title, notes, date, done }
}

function readItem(data: Row, source: Source): PlannerItem | undefined {
  if (source.service === 'todoist' && data.project_id !== source.id) return
  const value = source.service === 'calendar' ? eventValue(data) : taskValue(data, source.service)
  if (!value) return
  const msTime = data.completedDateTime ? row(data.completedDateTime) : undefined
  const completed = msTime?.timeZone === 'UTC' ? str(msTime.dateTime).replace(/Z?$/, 'Z') : str(data.completed ?? data.completed_at)
  return {
    id: identifier(data.id),
    version: str(data.etag ?? data['@odata.etag'] ?? data.updated_at ?? data.lastModifiedDateTime),
    value,
    completedAt: value.kind === 'task' && value.done && Number.isFinite(Date.parse(completed)) ? new Date(completed).toISOString() : undefined,
  }
}

async function todoistCompleted(request: Request, source: Source) {
  // Todoist only returns open items from /tasks. Its history endpoint accepts at most three months.
  const now = Date.now()
  const query = new URLSearchParams({ project_id: source.id, since: new Date(now - 89 * 86400000).toISOString(), until: new Date(now).toISOString() })
  const rows = await pages(request, 'todoist', '/api/v1/tasks/completed/by_completion_date?' + query, true)
  return rows.map((item): Row => ({ ...item, checked: true }))
}

export async function remoteItems(request: Request, source: Source, linked?: string[]): Promise<PlannerItem[]> {
  const { service } = source
  // Avoid paging years of calendar data to check a handful of linked items.
  if (linked && !linked.length) return []
  if (linked && (service === 'calendar' || linked.length <= 5) && service !== 'todoist') {
    const items: PlannerItem[] = []
    for (const id of new Set(linked)) {
      try {
        const result = await request(providers[service].connection, collectionPath(source) + '/' + pathId(id))
        const item = readItem(row(result), source)
        if (item?.id === id) items.push(item)
      } catch (e) {
        const status = (e as { status?: number })?.status
        if (status !== 404 && status !== 410) throw e
      }
    }
    return items
  }
  const query = {
    calendar: '?maxResults=250&showDeleted=false&singleEvents=false',
    googleTasks: '?maxResults=100&showCompleted=true&showHidden=true',
    microsoft: '',
    todoist: '?project_id=' + encodeURIComponent(source.id),
  }[service]
  const values = await pages(request, providers[service].connection, collectionPath(source) + query)
  if (service === 'todoist') values.push(...await todoistCompleted(request, source))
  const result = new Map<string, PlannerItem>()
  for (const raw of values) {
    const item = readItem(raw, source)
    if (item && !result.has(item.id)) result.set(item.id, item)
  }
  return [...result.values()]
}

export async function currentRemote(request: Request, source: Source, expected: PlannerItem) {
  if (source.service === 'todoist' && expected.value.kind === 'task' && expected.value.done) {
    const completed = await todoistCompleted(request, source)
    const raw = completed.find((item) => item.id === expected.id)
    return raw && readItem(raw, source)
  }
  const data = await request(providers[source.service].connection, collectionPath(source) + '/' + pathId(expected.id))
  return readItem(row(data), source)
}

function instant(date: string, time: string) {
  const value = new Date(date + 'T' + time + ':00')
  if (!Number.isFinite(value.getTime()) || dateKey(value) !== date || value.toTimeString().slice(0, 5) !== time) {
    throw new Error('This time does not exist in your local time zone. Check the event before syncing.')
  }
  return value.toISOString()
}

function calendarBody(value: Extract<PlannerValue, { kind: 'event' }>, previous?: PlannerValue) {
  const body: Row = {}
  if (previous?.title !== value.title) body.summary = value.title
  if (previous?.notes !== value.notes) body.description = value.notes
  // A text edit alone must not discard an event's original time zone or sub-minute precision.
  if (previous?.kind === 'event' && previous.date === value.date && previous.endDate === value.endDate &&
      previous.startTime === value.startTime && previous.endTime === value.endTime) return body
  const end = value.endDate ?? value.date
  if (value.startTime && value.endTime) {
    body.start = { dateTime: instant(value.date, value.startTime) }
    body.end = { dateTime: instant(end, value.endTime) }
  } else {
    body.start = { date: value.date }
    body.end = { date: addDays(end, 1) }
  }
  return body
}

function taskBody(source: Source, value: Extract<PlannerValue, { kind: 'task' }>, previous?: PlannerValue) {
  const before = previous?.kind === 'task' ? previous : undefined
  const body: Row = {}
  const todoist = source.service === 'todoist'
  const microsoft = source.service === 'microsoft'
  if (before?.title !== value.title) body[todoist ? 'content' : 'title'] = value.title
  if (before?.notes !== value.notes) {
    if (microsoft) body.body = { contentType: 'text', content: value.notes }
    else body[todoist ? 'description' : 'notes'] = value.notes
  }
  if (before?.date !== value.date) {
    if (todoist) {
      if (value.date) body.due_date = value.date
      else Object.assign(body, { due_string: 'no date', due_lang: 'en' })
    } else if (microsoft) {
      body.dueDateTime = value.date ? { dateTime: value.date + 'T00:00:00', timeZone: 'UTC' } : null
    } else body.due = value.date ? value.date + 'T00:00:00.000Z' : null
  }
  if (todoist && !before) body.project_id = source.id
  if (!todoist && before?.done !== value.done) {
    body.status = value.done ? 'completed' : microsoft ? 'notStarted' : 'needsAction'
    if (!microsoft && before?.done) body.completed = null
  }
  return body
}

async function writeTodoist(request: Request, source: Source, local: PlannerItem, previous?: PlannerItem): Promise<PlannerItem> {
  const { value } = local
  if (value.kind !== 'task') throw new Error('Expected a task.')
  const base = collectionPath(source)
  const body = taskBody(source, value, previous?.value)
  const post = (path: string, payload?: Row) =>
    request('todoist', path, { method: 'POST', body: payload, headers: { 'X-Request-Id': randomUUID() } })
  const wasDone = previous?.value.kind === 'task' && previous.value.done
  let id = previous?.id
  if (!id) {
    if (value.done) throw new Error('Export an open task first. Completed Todoist tasks can be linked to an existing item.')
    id = identifier(row(await post(base, body)).id)
  } else {
    const path = base + '/' + pathId(id)
    if (wasDone && value.done) throw new Error('Reopen this Todoist task before editing it.')
    if (wasDone) await post(path + '/reopen')
    if (Object.keys(body).length) await post(path, body)
    if (value.done) await post(path + '/close')
  }
  // Todoist completion is a separate operation. Don't advance a baseline until we see the result.
  const result = await currentRemote(request, source, { ...local, id })
  if (!result) throw new Error('Todoist has not confirmed this change yet. Refresh before trying again.')
  return result
}

/** The caller checks the latest pair first. Use conditional updates where an ETag is available. */
export async function saveRemote(request: Request, source: Source, local: PlannerItem, previous?: PlannerItem): Promise<PlannerItem> {
  const { service } = source
  if (service === 'todoist') return writeTodoist(request, source, local, previous)
  const path = collectionPath(source) + (previous ? '/' + pathId(previous.id) : '')
  const body = local.value.kind === 'event' ? calendarBody(local.value, previous?.value) : taskBody(source, local.value, previous?.value)
  const useTag = previous?.version && (service !== 'microsoft' || previous.version.includes('"'))
  if (previous && service === 'calendar' && !useTag) throw new Error('Missing calendar version. Check again before syncing.')
  const result = await request(providers[service].connection, path, {
    method: previous ? 'PATCH' : 'POST',
    ...(useTag && { headers: { 'If-Match': previous.version } }),
    body,
  })
  const saved = readItem(row(result), source)
  if (!saved || (previous && saved.id !== previous.id)) {
    throw new Error('The service returned an unexpected item. Refresh the list before trying again.')
  }
  return saved
}
