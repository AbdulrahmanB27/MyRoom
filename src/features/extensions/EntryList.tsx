import { ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useMatch, useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { announceDataChange, announceLocalDataChange, useRemoteChanges } from '@/core/storage/changeFeed'
import { Button, DateField, Input, LoadingState, Panel, SearchInput, SettingRow, Switch, UnsavedNotice } from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { useUnsavedEscape } from '@/design/keyboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { moduleId, type ListDefinition } from './schema'
import { entryService, entrySummary, type Entry, type EntryValues } from './service'

interface ListProps {
  definition: ListDefinition
}

function useEntries(definition: ListDefinition) {
  const storage = useStorage()
  return useMemo(() => entryService(storage, definition), [storage, definition])
}

export function ListWidget({ definition }: ListProps) {
  const service = useEntries(definition)
  const rows = useWidgetValue(() => service.list().catch(() => null), [service])
  if (rows === null) return <span className="text-xs text-ink-soft">Couldn’t read this list</span>
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{rows?.length ?? '–'}</span>
      <span className="ml-2 text-xs text-ink-soft">{rows?.length === 1 ? 'entry' : 'entries'}</span>
      <span className="mt-2 block space-y-1">
        {rows?.slice(0, 3).map((entry) => (
          <span key={entry.id} className="block truncate text-xs">{entry.title}</span>
        ))}
      </span>
    </span>
  )
}

function EditEntry({ definition, entry, close }: ListProps & { entry?: Entry; close: () => void }) {
  const service = useEntries(definition)
  const [title, setTitle] = useState(entry?.title ?? '')
  const [values, setValues] = useState<EntryValues>(entry?.values ?? {})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = title !== (entry?.title ?? '') || JSON.stringify(values) !== JSON.stringify(entry?.values ?? {})

  async function save(remove = false) {
    if (busy) return
    setBusy(true)
    try {
      if (entry && remove) {
        if (!await confirmAction({
          title: `Delete “${entry.title}”?`,
          message: 'This also removes its links and cannot be undone.',
          confirmLabel: 'Delete', tone: 'danger',
        })) return
        await service.remove(entry.id)
      } else if (entry) {
        await service.update(entry.id, title, values)
      } else {
        await service.create(title, values)
      }
      announceDataChange(moduleId(definition) + '.entries')
      announceLocalDataChange()
      close()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Couldn’t save this entry. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const confirming = useUnsavedEscape({ dirty, onLeave: close, onSave: () => void save() })
  return (
    <div className="space-y-4">
      <Panel>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void save() }}>
          <label className="block space-y-1 text-sm">
            <span>Title</span>
            <Input autoFocus value={title} required maxLength={240} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <div className="divide-y divide-line">
            {definition.fields.map(({ key, label, type }) => {
              const value = values[key]
              const change = (next: string | boolean) => setValues((old) => ({ ...old, [key]: next }))
              return (
                <SettingRow key={key} label={label}>
                  {type === 'checkbox' ? (
                    <Switch checked={value === true} label={label} onChange={change} />
                  ) : type === 'date' ? (
                    <DateField aria-label={label} clearable value={String(value ?? '')} onChange={change} />
                  ) : (
                    <Input aria-label={label} value={String(value ?? '')} type={type} step={type === 'number' ? 'any' : undefined}
                      maxLength={500} onChange={(event) => change(event.target.value)} />
                  )}
                </SettingRow>
              )
            })}
          </div>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <UnsavedNotice show={confirming} />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" disabled={busy || !title.trim()}>{entry ? 'Save changes' : 'Add entry'}</Button>
            <Button variant="ghost" onClick={close} disabled={busy}>Cancel</Button>
            {entry && (
              <Button variant="ghost" className="ml-auto" disabled={busy} onClick={() => void save(true)}>
                <Trash2 className="size-4" /> Delete
              </Button>
            )}
          </div>
        </form>
      </Panel>
      {entry && <LinkedItemsPanel module={moduleId(definition)} type="entry" id={entry.id} />}
    </div>
  )
}

export function EntryList({ definition }: ListProps) {
  const base = useModuleBasePath(moduleId(definition))
  const navigate = useNavigate()
  const itemId = useMatch(base + '/item/:id')?.params.id
  const adding = useMatch(base + '/new')
  const [query, setQuery] = useState('')
  const service = useEntries(definition)
  const changed = useRemoteChanges((state) => state.data)
  const added = useQuickAdd((state) => state.added)
  const [retry, setRetry] = useState(0)
  const entries = useAsyncValue(() => service.list().catch(() => null), [service, changed, added, retry], { keepPrevious: true })
  const close = () => navigate(base, { replace: true })
  if (entries === undefined) return <LoadingState />
  if (!entries) {
    return <Button onClick={() => setRetry((value) => value + 1)}>Couldn’t read entries. Try again</Button>
  }
  if (itemId || adding) {
    const entry = entries.find((row) => row.id === itemId)
    if (itemId && !entry) return <Button onClick={close}>Entry unavailable. Back to list</Button>
    return <EditEntry key={itemId ?? 'new'} definition={definition} entry={entry} close={close} />
  }
  const needle = query.trim().toLowerCase()
  const visible = entries.filter((row) => (row.title + ' ' + entrySummary(definition, row.values)).toLowerCase().includes(needle))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput className="min-w-32 flex-1" value={query} onChange={(event) => setQuery(event.target.value)}
          aria-label="Filter entries" placeholder="Filter entries…" />
        <Button variant="primary" onClick={() => navigate(base + '/new')}><Plus className="size-4" /> New entry</Button>
      </div>
      {visible.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-panel border border-line bg-surface">
          {visible.map((entry) => (
            <li key={entry.id}>
              <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-surface-2"
                onClick={() => navigate(base + '/item/' + encodeURIComponent(entry.id))}>
                <span className="min-w-0 space-y-1 wrap-anywhere">
                  <span className="block text-sm font-medium">{entry.title}</span>
                  <span className="block text-xs text-ink-soft">{entrySummary(definition, entry.values)}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-ink-faint" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Panel className="space-y-2 text-center">
          <p className="font-medium">{needle ? 'No matching entries' : 'Start your list'}</p>
          {!needle && <p className="text-sm text-ink-soft">{definition.description}</p>}
        </Panel>
      )}
    </div>
  )
}
