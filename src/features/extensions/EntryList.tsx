import { ArrowDown, ArrowUp, Check, ChevronRight, Download, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useMatch, useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { announceDataChange, announceLocalDataChange, useRemoteChanges } from '@/core/storage/changeFeed'
import { Button, DateField, IconButton, Input, LoadingState, Panel, SearchInput, Select, SettingRow, Switch, Tabs, UnsavedNotice } from '@/design/components'
import { downloadCsv, toCsv } from '@/core/utils/csv'
import { cn } from '@/design/cn'
import { confirmAction } from '@/design/dialogs'
import { useUnsavedEscape } from '@/design/keyboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { listRows, sortEntries, summarizeList, type SortKey } from './listStats'
import { ListReport } from './ListReport'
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
      {rows && rows.length > 0 && summarizeList(rows, definition).checks.slice(0, 1).map(({ field, done }) => (
        <span key={field.key} className="block text-xs text-ink-soft">{done} of {rows.length} {field.label.toLowerCase()}</span>
      ))}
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
  const [page, setPage] = useState('entries')
  // By when it was added, so ticking or editing an entry never moves it from under the pointer.
  const [sort, setSort] = useState<SortKey>('added')
  const [descending, setDescending] = useState(true)
  const [filter, setFilter] = useState('')
  const [error, setError] = useState('')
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
  const checks = definition.fields.filter((field) => field.type === 'checkbox')
  const [filterKey, wanted] = filter.split(':')
  const visible = sortEntries(entries.filter((row) =>
    (row.title + ' ' + entrySummary(definition, row.values)).toLowerCase().includes(needle)
    && (!filter || (row.values[filterKey] === true) === (wanted === 'yes'))), definition, sort, descending)

  function changeSort(next: SortKey) {
    setSort(next)
    // Names read from A; dates, figures and ticks start from the latest or largest.
    const type = definition.fields.find((field) => 'field:' + field.key === next)?.type
    setDescending(next !== 'title' && type !== 'text')
  }

  async function tick(entry: Entry, key: string, checked: boolean) {
    setError('')
    try {
      await service.update(entry.id, entry.title, { ...entry.values, [key]: checked })
      announceDataChange(moduleId(definition) + '.entries')
      announceLocalDataChange()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Couldn’t save this change. Please try again.')
    }
  }

  return (
    <div className="space-y-4">
      {entries.length > 0 && <Tabs items={[{ id: 'entries', label: 'Entries' }, { id: 'stats', label: 'Stats' }]} activeId={page} onSelect={setPage} />}
      {page === 'stats' && entries.length > 0 ? <ListReport definition={definition} entries={entries} /> : <>
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput className="min-w-32 flex-1" value={query} onChange={(event) => setQuery(event.target.value)}
          aria-label="Filter entries" placeholder="Filter entries…" />
        <Button variant="primary" onClick={() => navigate(base + '/new')}><Plus className="size-4" /> New entry</Button>
      </div>
      {entries.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="Sort by" value={sort} onChange={(event) => changeSort(event.target.value as SortKey)}>
            <option value="added">Date added</option>
            <option value="updated">Last changed</option>
            <option value="title">Title</option>
            {definition.fields.map((field) => <option key={field.key} value={'field:' + field.key}>{field.label}</option>)}
          </Select>
          <IconButton label={descending ? 'Descending. Switch to ascending' : 'Ascending. Switch to descending'} onClick={() => setDescending(!descending)}>
            {descending ? <ArrowDown className="size-4" /> : <ArrowUp className="size-4" />}
          </IconButton>
          {checks.length > 0 && <Select aria-label="Show" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="">All entries</option>
            {checks.map((field) => [
              <option key={field.key + ':yes'} value={field.key + ':yes'}>{field.label}</option>,
              <option key={field.key + ':no'} value={field.key + ':no'}>Not {field.label.toLowerCase()}</option>,
            ])}
          </Select>}
          <IconButton className="ml-auto" label="Download these entries as CSV" tipAlign="end"
            onClick={() => downloadCsv(definition.id, toCsv(listRows(visible, definition)))}><Download className="size-4" /></IconButton>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {visible.length ? (
        <ul className="divide-y divide-line rounded-panel border border-line bg-surface">
          {visible.map((entry) => (
            <li key={entry.id} className="flex items-center first:[&>button]:rounded-t-panel last:[&>button]:rounded-b-panel">
              {checks.slice(0, 1).map((field) => (
                <button key={field.key} type="button" role="checkbox" aria-checked={entry.values[field.key] === true}
                  aria-label={`${field.label}: ${entry.title}`} data-tip={field.label} data-tip-align="start"
                  className="group/tick flex shrink-0 self-stretch items-center pr-1 pl-4 pointer-coarse:min-w-11"
                  onClick={() => void tick(entry, field.key, entry.values[field.key] !== true)}>
                  <span className={cn('flex size-5 items-center justify-center rounded-md border transition-colors duration-150',
                    entry.values[field.key] === true ? 'border-transparent bg-success text-surface' : 'border-ink-faint group-hover/tick:border-ink')}>
                    {entry.values[field.key] === true && <Check className="size-3.5" aria-hidden />}
                  </span>
                </button>
              ))}
              <button type="button" className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-3 text-left hover:bg-surface-2"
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
          <p className="font-medium">{entries.length ? 'No matching entries' : 'Start your list'}</p>
          {!entries.length && <p className="text-sm text-ink-soft">{definition.description}</p>}
        </Panel>
      )}
      </>}
    </div>
  )
}
