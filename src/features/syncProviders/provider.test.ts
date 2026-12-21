import { describe, expect, it, vi } from 'vitest'
import type { PlannerItem } from '@/core/types/plannerSync'
import { remoteItems, saveRemote, sources, type Request, type Source } from './provider'

const list = (service: Source['service']): Source => ({ id: 'list', name: 'Work', service, account: 'me' })
const task = (done: boolean): PlannerItem => ({
  id: 'todo', version: 'rev', value: { kind: 'task', title: 'Write', notes: '', date: '2027-01-02', done },
})

describe('Google provider adapters', () => {
  it('pages and encodes the cursor without replacing original filters', async () => {
    const request = vi.fn<Request>()
      .mockResolvedValueOnce({ items: [{ id: 'work@example.com', summary: 'Work' }], nextPageToken: 'A+&=' })
      .mockResolvedValueOnce({ items: [{ id: 'travel', summary: 'Travel' }] })
    expect((await sources(request, 'calendar', 'me')).map((entry) => entry.name)).toEqual(['Work', 'Travel'])
    expect(request).toHaveBeenLastCalledWith('google', '/calendar/v3/users/me/calendarList?minAccessRole=writer&pageToken=A%2B%26%3D')
  })

  it('does not accept incomplete or looping results', async () => {
    const incomplete = vi.fn<Request>().mockResolvedValueOnce({ items: [], nextPageToken: 'second' }).mockRejectedValueOnce(new Error('429'))
    await expect(remoteItems(incomplete, list('googleTasks'))).rejects.toThrow('429')
    await expect(remoteItems(async () => ({ items: [], nextPageToken: 'same' }), list('calendar'))).rejects.toThrow('partial list')
  })

  it('converts instants while preserving original precision and timezone on title-only edits', async () => {
    const calendar = { ...list('calendar'), id: 'work@example.com' }
    const event = {
      id: 'appointment', summary: 'Bank', etag: '"1"',
      start: { dateTime: '2026-05-04T23:30:22-05:00' }, end: { dateTime: '2026-05-05T01:30:22-05:00' },
    }
    const request = vi.fn<Request>()
      .mockResolvedValueOnce({ items: [event, { ...event, id: 'series', recurrence: ['RRULE:FREQ=DAILY'] },
        { ...event, id: 'meeting', attendees: [{ email: 'other@example.com' }] }] })
      .mockResolvedValueOnce({ ...event, summary: 'Bank visit' })
    const results = await remoteItems(request, calendar)
    expect(results).toHaveLength(1)
    const [previous] = results
    expect(previous.value).toMatchObject({ startTime: new Date(event.start.dateTime).toTimeString().slice(0, 5) })
    const updated = { ...previous, value: { ...previous.value, title: 'Bank visit' } }
    await saveRemote(request, calendar, updated, previous)
    expect(request).toHaveBeenLastCalledWith('google', '/calendar/v3/calendars/work%40example.com/events/appointment', {
      method: 'PATCH', headers: { 'If-Match': '"1"' }, body: { summary: 'Bank visit' },
    })
    await expect(saveRemote(request, calendar, updated, { ...previous, version: '' })).rejects.toThrow('version')
  })

  it('uses date-only task due dates, includes hidden completed tasks and skips assignment-only tasks', async () => {
    const item = { id: 'todo', title: 'Write', due: '2027-01-02T00:00:00Z', status: 'completed', etag: '"rev"' }
    const request = vi.fn<Request>()
      .mockResolvedValueOnce({ items: [item, { ...item, id: 'assignment', assignmentInfo: {} }] })
      .mockResolvedValueOnce({ ...item, due: null, status: 'needsAction' })
    const items = await remoteItems(request, list('googleTasks'))
    expect(items.map((i) => i.value)).toEqual([task(true).value])
    expect(request.mock.calls[0][1]).toContain('showCompleted=true&showHidden=true')
    await saveRemote(request, list('googleTasks'), { ...task(false), value: { ...task(false).value, date: undefined } } as PlannerItem, items[0])
    expect(request.mock.calls[1][2]?.body).toEqual({ status: 'needsAction', completed: null, due: null })
  })
})

describe('Microsoft To Do', () => {
  it('accepts Graph paging only on the same collection and keeps rich notes and repeating tasks out of updates', async () => {
    const url = '/v1.0/me/todo/lists/list/tasks'
    const first = { id: 'a', title: 'Write', status: 'inProgress', dueDateTime: { dateTime: '2027-01-02T00:00:00.0000000', timeZone: 'UTC' } }
    const request = vi.fn<Request>()
      .mockResolvedValueOnce({ value: [first], '@odata.nextLink': 'https://graph.microsoft.com' + url + '?$skip=1' })
      .mockResolvedValueOnce({ value: [{ ...first, id: 'b', recurrence: {} }, { ...first, id: 'c', body: { contentType: 'html', content: '<p>x</p>' } }] })
    const results = await remoteItems(request, list('microsoft'))
    expect(results.map((i) => i.value)).toEqual([task(false).value])
    expect(request).toHaveBeenLastCalledWith('microsoft', url + '?$skip=1')
    for (const next of ['https://example.com' + url, 'https://graph.microsoft.com/v1.0/me']) {
      await expect(remoteItems(async () => ({ value: [], '@odata.nextLink': next }), list('microsoft'))).rejects.toThrow('paging link')
    }
  })

  it('patches completion only, passing through a weak ETag', async () => {
    const request = vi.fn<Request>().mockResolvedValue({ id: 'todo', title: 'Write', status: 'completed' })
    await saveRemote(request, list('microsoft'), task(true), { ...task(false), version: 'W/"version"' })
    expect(request).toHaveBeenCalledWith('microsoft', '/v1.0/me/todo/lists/list/tasks/todo', {
      method: 'PATCH', headers: { 'If-Match': 'W/"version"' }, body: { status: 'completed' },
    })
  })
})

describe('Todoist API v1', () => {
  const row = { id: 'todo', project_id: 'list', content: 'Write', due: { date: '2027-01-02' }, checked: false }

  it('reads paginated active tasks and recent completions with separate wire formats', async () => {
    const request = vi.fn<Request>()
      .mockResolvedValueOnce({ results: [row], next_cursor: 'more' })
      .mockResolvedValueOnce({ results: [{ ...row, id: 'repeat', due: { is_recurring: true } }, { ...row, id: 'other', project_id: 'outside' }] })
      .mockResolvedValueOnce({ items: [{ ...row, id: 'old', completed_at: '2027-01-03T04:05:06Z' }] })
    const results = await remoteItems(request, list('todoist'))
    expect(results.map((i) => i.value)).toEqual([task(false).value, task(true).value])
    expect(request.mock.calls[1][1]).toBe('/api/v1/tasks?project_id=list&cursor=more')
    expect(request.mock.calls[2][1]).toContain('/api/v1/tasks/completed/by_completion_date?project_id=list&since=')
  })

  it('confirms a close or reopen with a read and rejects an unconfirmed close', async () => {
    const request = vi.fn<Request>()
      .mockResolvedValueOnce(undefined).mockResolvedValueOnce({ items: [row] })
      .mockResolvedValueOnce(undefined).mockResolvedValueOnce(row)
      .mockResolvedValueOnce(undefined).mockResolvedValueOnce({ items: [] })
    const source = list('todoist')
    expect((await saveRemote(request, source, task(true), task(false))).value).toEqual(task(true).value)
    expect(request.mock.calls[0][1]).toBe('/api/v1/tasks/todo/close')
    expect(request.mock.calls[0][2]?.headers?.['X-Request-Id']).toBeTruthy()
    expect((await saveRemote(request, source, task(false), task(true))).value).toEqual(task(false).value)
    expect(request.mock.calls[2][1]).toBe('/api/v1/tasks/todo/reopen')
    await expect(saveRemote(request, source, task(true), task(false))).rejects.toThrow('confirmed')
  })
})
