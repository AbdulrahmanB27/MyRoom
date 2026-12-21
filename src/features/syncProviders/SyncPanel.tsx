import { useEffect, useRef, useState } from 'react'
import { registry } from '@/core/registry/registry'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import type { PlannerItem } from '@/core/types/plannerSync'
import { Button, Select } from '@/design/components'
import { onlineRequest } from '@/features/online/client'
import { providers, sources, type Connection, type Request, type Service, type Source } from './provider'
import { commit, review, type Pair, type Review } from './sync'

interface Props {
  connected: Connection[]
  accounts: Partial<Record<Connection, string>>
}

const hints: Record<Service, string> = {
  calendar: 'Single events without guests. Timed events need an end time and display in this computer’s time zone.',
  googleTasks: 'Includes completed tasks. Assigned tasks stay in Google.',
  microsoft: 'For Samsung Reminder, turn on “Sync with Microsoft To Do” on your phone and choose the same To Do list here. Repeating tasks and HTML notes stay in Microsoft.',
  todoist: 'Includes open tasks and the last 89 days of completions. Repeating tasks and timed deadlines stay in Todoist. Export open tasks only.',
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
}

function LinkedItems({ items, busy, apply, name }: {
  items: Pair[]
  busy: boolean
  apply: (actions: Parameters<typeof commit>[1][]) => void
  name: string
}) {
  const ready = items.filter((pair) => pair.state === 'pull' || pair.state === 'push' || pair.state === 'align')
  const conflicts = items.filter((pair) => pair.state === 'conflict')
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
      {pair.state === 'conflict' && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => apply([{ type: 'push', pair }])}>Keep MyRoom copy</Button>
          <Button size="sm" disabled={busy} onClick={() => apply([{ type: 'pull', pair }])}>Keep {name} copy</Button>
        </div>
      )}
    </div>
  )
  return (
    <div className="space-y-2">
      <p className="font-medium">{items.length} linked · {conflicts.length} to review · {paused.length} paused</p>
      <p className="text-xs text-ink-soft">Sync applies one-sided changes. Choosing a copy replaces the other copy’s shared fields. Unlinking leaves both copies intact.</p>
      {conflicts.map(renderPair)}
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

function SourcePanel({ service, account }: { service: Service; account: string }) {
  const storage = useStorage()
  const provider = providers[service]
  const planner = registry.get(provider.module)?.capabilities?.sync
  const [lists, setLists] = useState<Source[]>([])
  const [listId, setListId] = useState('')
  const [preview, setPreview] = useState<Review>()
  const [localId, setLocalId] = useState('')
  const [remoteId, setRemoteId] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  const request: Request = (provider, path, options) => {
    if (!active.current) throw new Error('Sync stopped.')
    return onlineRequest(provider, path, { ...options, expectedAccount: account })
  }
  const source = lists.find((list) => list.id === listId)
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
      const context = { storage, source, planner, request, active: () => active.current }
      for (const action of actions) {
        if (!active.current) return ''
        await commit(context, action)
      }
      setPreview(await review(context))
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

export function SyncPanel({ connected, accounts }: Props) {
  const [choice, setChoice] = useState<Service>()
  const options = (Object.keys(providers) as Service[]).filter((key) => connected.includes(providers[key].connection))
  const service = choice && options.includes(choice) ? choice : options[0]
  if (!service) return null
  const account = accounts[providers[service].connection]
  return (
    <section aria-label="Planner sync" className="min-w-0 space-y-3 text-sm text-ink">
      <h3 className="font-semibold">Planner sync</h3>
      <p className="text-ink-soft">Sync on demand. Shared fields include the title, notes, dates, event times and task completion.</p>
      <Select aria-label="Sync service" value={service} onChange={(e) => setChoice(e.target.value as Service)}>
        {options.map((key) => <option key={key} value={key}>{providers[key].name}</option>)}
      </Select>
      {account
        ? <SourcePanel key={service + account} service={service} account={account} />
        : <p>Reconnect this account to start syncing.</p>}
    </section>
  )
}
