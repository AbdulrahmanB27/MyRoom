import { useEffect, useRef, useState } from 'react'
import { registry } from '@/core/registry/registry'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import type { PlannerItem } from '@/core/types/plannerSync'
import { Button, Select } from '@/design/components'
import { onlineRequest } from '@/features/online/client'
import { recordReview, reportEvent, reportsFor, type Report } from './background'
import { accountKey, desktopPermissions } from './permissions'
import { providers, sources, type Connection, type Request, type Service, type Source } from './provider'
import { commit, review, scopeOf, type Pair, type Review } from './sync'

interface Props {
  connected: Connection[]
  accounts: Partial<Record<Connection, string>>
}

const hints: Record<Service, string> = {
  calendar: 'Single events without guests. Timed events need an end time and display in this computer’s time zone.',
  googleTasks: 'Includes completed tasks. Assigned tasks stay in Google.',
  microsoft: 'For Samsung Reminder, turn on “Sync with Microsoft To Do” on your phone and choose the same To Do list here. Repeating tasks and HTML notes stay in Microsoft.',
  todoist: 'Includes open tasks and the last 89 days of completions. Repeating tasks and timed deadlines stay in Todoist. Reopen completed tasks in MyRoom to sync edits or export them.',
}

function label({ value }: PlannerItem) {
  const when = value.kind === 'task'
    ? [value.done ? 'Done' : 'Open', value.date].filter(Boolean).join(' · ')
    : [value.date, value.startTime, value.endDate || value.endTime ? '–' : '', value.endDate, value.endTime].filter(Boolean).join(' ')
  return value.title + ' · ' + when
}

function Preview({ name, item }: { name: string; item?: PlannerItem }) {
  return (
    <div className="min-w-0 flex-1 break-words">
      <div className="text-xs text-ink-soft">{name}</div>
      <div className="font-medium">{item ? label(item) : 'Unavailable'}</div>
      {item?.value.notes && <div className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap text-ink-soft">{item.value.notes}</div>}
    </div>
  )
}

const states: Record<Pair['state'], string> = {
  conflict: 'Different versions · choose which copy to keep',
  paused: 'Missing or unsupported · sync paused',
  pull: 'Update MyRoom',
  push: 'Update online',
  matched: 'Up to date',
  align: 'Changes already match',
  approval: 'Matching copies · approval needed on this PC',
}

function LinkedItems({ items, busy, apply, name }: {
  items: Pair[]
  busy: boolean
  apply: (actions: Parameters<typeof commit>[1][]) => void
  name: string
}) {
  const ready = items.filter((pair) => pair.state === 'pull' || pair.state === 'push' || pair.state === 'align')
  const conflicts = items.filter((pair) => pair.state === 'conflict')
  const approvals = items.filter((pair) => pair.state === 'approval')
  const paused = items.filter((pair) => pair.state === 'paused')
  const matched = items.filter((pair) => pair.state === 'matched')
  const renderPair = (pair: Pair) => (
    <div key={pair.link.id} className="space-y-2 border-t border-line py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{states[pair.state]}</strong>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => apply([{ type: 'unlink', pair }])}>Unlink</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Preview name="MyRoom" item={pair.local} />
        <Preview name={name} item={pair.remote} />
      </div>
      {(!pair.link.localId || !pair.link.remoteId) && (
        <p className="text-ink-soft">Copy interrupted. Check both places before unlinking. If the new copy exists, link the two existing items after unlinking.</p>
      )}
      {pair.state === 'approval' && (
        <Button size="sm" disabled={busy} onClick={() => apply([{ type: 'align', pair }])}>Enable automatic sync</Button>
      )}
      {pair.state === 'conflict' && (
        <>
          {!pair.approved && <p className="text-xs text-ink-soft">Choosing a copy also enables automatic sync for this pair on this PC.</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => apply([{ type: 'push', pair }])}>Keep MyRoom copy</Button>
            <Button size="sm" disabled={busy} onClick={() => apply([{ type: 'pull', pair }])}>Keep {name} copy</Button>
          </div>
        </>
      )}
    </div>
  )
  return (
    <div className="space-y-2">
      <p className="font-medium">{items.length} linked · {conflicts.length + approvals.length} to review · {paused.length} paused</p>
      <p className="text-xs text-ink-soft">Only one-sided changes sync automatically. Choosing a copy replaces the other copy’s shared fields. Unlinking leaves both copies intact.</p>
      {conflicts.map(renderPair)}
      {approvals.map(renderPair)}
      {ready.map(renderPair)}
      {ready.length > 0 && (
        <Button size="sm" variant="primary" disabled={busy} onClick={() => apply(ready.map((pair) => ({
          type: pair.state === 'push' ? 'push' : pair.state === 'pull' ? 'pull' : 'align', pair,
        })))}>
          Sync {ready.length} {ready.length === 1 ? 'change' : 'changes'}
        </Button>
      )}
      {paused.map(renderPair)}
      {matched.length > 0 && (
        <details>
          <summary className="cursor-pointer text-ink-soft">{matched.length} up to date</summary>
          {matched.map(renderPair)}
        </details>
      )}
    </div>
  )
}

function SourcePanel({ service, account, target }: { service: Service; account: string; target?: string }) {
  const storage = useStorage()
  const provider = providers[service]
  const planner = registry.get(provider.module)?.capabilities?.sync
  const [lists, setLists] = useState<Source[]>([])
  const [listId, setListId] = useState('')
  const [preview, setPreview] = useState<Review>()
  const [localId, setLocalId] = useState('')
  const [remoteId, setRemoteId] = useState('')
  const [busy, setBusy] = useState(target !== undefined)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  useEffect(() => {
    if (target === undefined || !planner) return
    let open = true
    const load = async () => {
      const read: Request = (connection, path) => {
        if (!open) throw new Error('Stopped.')
        return onlineRequest(connection, path, { expectedAccount: account })
      }
      const available = await sources(read, service, account)
      if (!open) return
      setLists(available)
      const keys = await Promise.all(available.map(scopeOf))
      const selected = target ? available[keys.indexOf(target)] : available[0]
      if (!selected) throw new Error('The list is unavailable. Check this account and its permissions.')
      setListId(selected.id)
      const result = await review({ storage, planner, source: selected, request: read, permissions: desktopPermissions })
      if (!open) return
      setPreview(result)
      await recordReview(window.localStorage, selected, result)
    }
    void load().catch((e) => {
      if (open) setError(e instanceof Error ? e.message : 'Unable to open this list.')
    }).finally(() => { if (open) setBusy(false) })
    return () => { open = false }
  }, [account, planner, service, storage, target])
  const request: Request = (provider, path, options) => {
    if (!active.current) throw new Error('Sync stopped.')
    return onlineRequest(provider, path, { ...options, expectedAccount: account })
  }
  const source = lists.find((list) => list.id === listId)
  // A tray check can finish while the user is looking at a manual preview.
  // Discard stale choices without issuing a second set of provider requests.
  useEffect(() => {
    if (!source || !preview || busy) return
    let open = true
    const listen = async () => {
      const [scope, owner] = await Promise.all([scopeOf(source), accountKey(service, account)])
      if (!open) return
      const report = reportsFor(window.localStorage, owner).find(row => row.scope === scope)
      const count = (state: Pair['state']) => preview.pairs.filter(pair => pair.state === state).length
      if (!report || report.changed || report.error || report.conflicts !== count('conflict') ||
        report.approvals !== count('approval') || report.paused !== count('paused')) {
        reset()
        setStatus('Sync updated this list. Check changes to see the latest copies.')
      }
    }
    const update = () => { void listen() }
    const fromWindow = (event: StorageEvent) => {
      if (event.key?.startsWith('myroom.sync.v1.status.')) update()
    }
    window.addEventListener('storage', fromWindow)
    window.addEventListener(reportEvent, update)
    return () => {
      open = false
      window.removeEventListener('storage', fromWindow)
      window.removeEventListener(reportEvent, update)
    }
  }, [source, preview, busy, service, account])
  const local = preview?.local.find((item) => item.id === localId)
  const remote = preview?.remote.find((item) => item.id === remoteId)
  const listName = service === 'calendar' ? 'calendar' : service === 'todoist' ? 'project' : 'list'

  function reset() {
    setError('')
    setStatus('')
    setPreview(undefined)
    setLocalId('')
    setRemoteId('')
  }

  async function run(operation: () => Promise<string>) {
    if (busy) return
    setBusy(true)
    reset()
    try {
      setStatus(await operation())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sync. Check changes again.')
    } finally {
      setBusy(false)
    }
  }

  function loadLists() {
    void run(async () => {
      setLists([])
      setListId('')
      const results = await sources(request, service, account)
      setLists(results)
      setListId(results[0]?.id ?? '')
      return results.length ? '' : 'No writable ' + listName + 's found.'
    })
  }

  function apply(actions: Parameters<typeof commit>[1][] = []) {
    if (!planner || !source) return
    void run(async () => {
      const context = { storage, source, planner, request, permissions: desktopPermissions, active: () => active.current }
      for (const action of actions) {
        if (!active.current) return ''
        await commit(context, action)
      }
      const result = await review(context)
      setPreview(result)
      await recordReview(window.localStorage, source, result)
      return 'Checked at ' + new Date().toLocaleTimeString()
    })
  }

  if (!planner) return <p>Enable the {provider.module} module to sync.</p>
  return (
    <div className="min-w-0 space-y-3" aria-busy={busy}>
      <p className="text-xs text-ink-soft">{hints[service]}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={busy} onClick={loadLists}>Load {listName}s</Button>
        {lists.length > 0 && <>
          <Select className="min-w-0 flex-1" aria-label={'Choose ' + listName} disabled={busy} value={listId}
            onChange={(event) => { reset(); setListId(event.target.value) }}>
            {lists.map((list) => <option value={list.id} key={list.id}>{list.name}</option>)}
          </Select>
          <Button variant="primary" size="sm" disabled={busy || !source} onClick={() => apply()}>Check changes</Button>
        </>}
      </div>
      <p role="status" className="text-xs text-ink-soft">{busy ? 'Working…' : status}</p>
      {error && <p role="alert" className="text-danger">{error} Refresh the preview before retrying. Some changes may already have been saved.</p>}
      {preview && <>
        {preview.pairs.length > 0 && <LinkedItems items={preview.pairs} busy={busy} apply={apply} name={provider.name} />}
        <div className="space-y-3 border-t border-line pt-3">
          <p className="font-medium">Link individual {planner.kind}s</p>
          <p className="text-xs text-ink-soft">Choose one item to copy and link it, or choose both to pair existing copies. Only linked items sync. Deletions never sync.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Select aria-label="Unlinked MyRoom item" value={localId} onChange={(e) => setLocalId(e.target.value)}>
                <option value="">MyRoom ({preview.local.length})</option>
                {preview.local.map((item) => <option key={item.id} value={item.id}>{label(item)}</option>)}
              </Select>
              {local && <Preview name="MyRoom" item={local} />}
            </div>
            <div className="min-w-0 space-y-2">
              <Select aria-label={'Unlinked ' + provider.name + ' item'} value={remoteId} onChange={(e) => setRemoteId(e.target.value)}>
                <option value="">{provider.name} ({preview.remote.length})</option>
                {preview.remote.map((item) => <option key={item.id} value={item.id}>{label(item)}</option>)}
              </Select>
              {remote && <Preview name={provider.name} item={remote} />}
            </div>
          </div>
          {local && remote
            ? <Button size="sm" onClick={() => apply([{ type: 'link', local, remote }])}>Link existing copies</Button>
            : local
              ? service === 'todoist' && local.value.kind === 'task' && local.value.done
                ? <p className="text-ink-soft">Reopen this task to export it or select an existing Todoist copy to link.</p>
                : <Button size="sm" onClick={() => apply([{ type: 'export', local }])}>Export to {provider.name} and link</Button>
              : remote && <Button size="sm" onClick={() => apply([{ type: 'import', remote }])}>Import into MyRoom and link</Button>}
        </div>
      </>}
    </div>
  )
}

function Activity({ service, account, onReview }: {
  service: Service
  account: string
  onReview: (scope: string) => void
}) {
  const [reports, setReports] = useState<Report[]>([])
  useEffect(() => {
    let open = true
    const load = () => {
      void accountKey(service, account).then((owner) => {
        if (open) setReports(reportsFor(window.localStorage, owner))
      })
    }
    load()
    const otherWindow = (e: StorageEvent) => { if (e.key?.startsWith('myroom.sync.v1.status.')) load() }
    window.addEventListener('storage', otherWindow)
    window.addEventListener(reportEvent, load)
    return () => {
      open = false
      window.removeEventListener('storage', otherWindow)
      window.removeEventListener(reportEvent, load)
    }
  }, [service, account])
  return reports.map((entry, index) => {
    const message = [
      entry.conflicts && entry.conflicts + (entry.conflicts === 1 ? ' conflict' : ' conflicts'),
      entry.approvals && entry.approvals + (entry.approvals === 1 ? ' needs approval' : ' need approval'),
      entry.paused && entry.paused + ' paused',
      entry.error,
    ].filter(Boolean).join(' · ')
    return (
      <div key={entry.scope} className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-2 p-3">
        <div className="min-w-0 flex-1">
          <span className="font-medium">{providers[service].name}{reports.length > 1 && ' · ' + (index + 1)}</span>
          <p className={entry.error ? 'text-danger' : 'text-xs text-ink-soft'}>
            {message || 'Checked ' + new Date(entry.checked).toLocaleString()}
          </p>
        </div>
        <Button size="sm" variant={message ? 'primary' : 'ghost'} onClick={() => onReview(entry.scope)}>
          {message ? 'Review' : 'Check now'}
        </Button>
      </div>
    )
  })
}

export function SyncPanel({ connected, accounts }: Props) {
  const [choice, setChoice] = useState<Service>()
  const [focus, setFocus] = useState<{ scope: string; version: number }>()
  const options = (Object.keys(providers) as Service[]).filter((key) => connected.includes(providers[key].connection))
  const service = choice && options.includes(choice) ? choice : options[0]
  if (!service) return null
  const account = accounts[providers[service].connection]
  return (
    <section aria-label="Planner sync" className="min-w-0 space-y-3 text-sm text-ink">
      <h3 className="font-semibold">Planner sync</h3>
      <p className="text-ink-soft">While online, MyRoom checks approved links about every five minutes on the host PC. It shares titles, notes, dates, event times and task completion. Restored links need your approval.</p>
      <div aria-live="polite" className="space-y-2">
        {options.map((key) => {
          const id = accounts[providers[key].connection]
          return id && <Activity key={key + id} service={key} account={id} onReview={(scope) => {
            setChoice(key)
            setFocus((prev) => ({ scope, version: (prev?.version ?? 0) + 1 }))
          }} />
        })}
      </div>
      <Select aria-label="Sync service" value={service} onChange={(e) => { setFocus(undefined); setChoice(e.target.value as Service) }}>
        {options.map((key) => <option key={key} value={key}>{providers[key].name}</option>)}
      </Select>
      {account
        ? <SourcePanel key={service + account + focus?.version} service={service} account={account} target={focus?.scope} />
        : <p>Reconnect this account to start syncing.</p>}
    </section>
  )
}
