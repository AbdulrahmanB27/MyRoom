import { Plus } from 'lucide-react'
import { useEffect, useId, useState, type KeyboardEvent, type Ref } from 'react'
import { useNavigate } from 'react-router-dom'
import { useModules } from '@/core/registry/useModules'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { globalSearch, type GlobalSearchHit } from '@/core/search/globalSearch'
import { Button, Panel, SearchInput, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'

interface SearchResults {
  /** The query these hits answer — while a newer one loads, the last answer stays up. */
  query: string
  hits: GlobalSearchHit[]
}

/**
 * The hits for `query` across every shown module. Keeps the last answer
 * while the next loads (a local search takes milliseconds), so the list
 * never blinks to "Searching…" and back on each key.
 */
function useSearchResults(query: string): SearchResults | undefined {
  const storage = useStorage()
  const modules = useModules()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  return useAsyncValue(
    async () => ({
      query,
      hits: await globalSearch(modules.filter((module) => !hidden.includes(module.id)), storage, query),
    }),
    [storage, query, hidden, modules],
    { keepPrevious: true },
  )
}

function hitKey({ module, item }: GlobalSearchHit): string {
  return `${module.id}:${item.id}`
}

/** With a search field that drives it (GlobalSearch): the listbox's id, the highlighted row and hover. */
interface Listbox {
  id: string
  activeIndex: number
  onHover: (index: number) => void
}

function ResultsPanel({ query, results, listbox, onOpen }: {
  query: string
  results: SearchResults | undefined
  listbox?: Listbox
  onOpen: (hit: GlobalSearchHit) => void
}) {
  const compose = useQuickAdd((state) => state.compose)
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const canQuickAdd = useModules().some((module) => module.capabilities?.quickAdd && !hidden.includes(module.id))
  const text = query.trim()

  if (!text) return null
  // Nothing to show yet: the first search, or the first after the field was emptied. The line
  // appears only if that takes a while (loading-delay), so a local search never flashes it.
  if (!results || (results.query.trim() === '' && results.query !== query)) {
    return (
      <Panel role="status" className="loading-delay p-4 text-sm text-ink-faint">
        Searching…
      </Panel>
    )
  }
  if (results.hits.length === 0) {
    return (
      <Panel className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4">
        <p className="min-w-0 text-sm text-ink-soft">Nothing matches “{text}”.</p>
        {canQuickAdd && (
          <Button size="sm" onClick={() => compose(text)} className="max-w-full">
            <Plus className="size-4 shrink-0" />
            <span className="min-w-0 truncate">Add “{text}” with Quick add</span>
          </Button>
        )}
      </Panel>
    )
  }
  return (
    <Panel className="max-h-80 overflow-y-auto p-2">
      <ul
        id={listbox?.id}
        role={listbox ? 'listbox' : undefined}
        aria-label={listbox ? 'Search results' : undefined}
        className="space-y-0.5"
      >
        {results.hits.map((hit, index) => {
          const { module, item } = hit
          const active = listbox?.activeIndex === index
          return (
            <li key={hitKey(hit)} role={listbox ? 'none' : undefined}>
              <button
                type="button"
                // In a listbox the field keeps focus and these are its options (aria-activedescendant).
                id={listbox ? `${listbox.id}-${index}` : undefined}
                role={listbox ? 'option' : undefined}
                aria-selected={listbox ? active : undefined}
                tabIndex={listbox ? -1 : undefined}
                onClick={() => onOpen(hit)}
                onMouseMove={listbox && !active ? () => listbox.onHover(index) : undefined}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left transition-colors duration-150',
                  'pointer-coarse:min-h-11',
                  active ? 'bg-surface-2' : 'hover:bg-surface-2',
                )}
              >
                <module.icon className="size-4 shrink-0" style={{ color: module.accentColor }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{item.title}</span>
                  {item.subtitle && <span className="block truncate text-xs text-ink-soft">{item.subtitle}</span>}
                </span>
                <Tag>{module.name}</Tag>
              </button>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

/**
 * Results for the hub-wide search, flat with module badges, under a search
 * field of the caller's own. Clicking or tabbing to a row opens it; for
 * the arrow keys and Enter from the field, use GlobalSearch instead.
 */
export function GlobalSearchResults({ query, pathPrefix, onNavigate }: {
  query: string
  /** '/simple' or '/room'. */
  pathPrefix: string
  onNavigate?: () => void
}) {
  const navigate = useNavigate()
  const results = useSearchResults(query)
  return (
    <ResultsPanel
      query={query}
      results={results}
      onOpen={({ module, item }) => {
        navigate(`${pathPrefix}/${module.basePath}/${item.path}`)
        onNavigate?.()
      }}
    />
  )
}

/**
 * Search everything: the field and its results as one combobox. ↑/↓
 * highlight a result (the first is highlighted as you type), Enter opens
 * it, Escape clears the query; nothing found offers the text to Quick add.
 * `float` drops the results over the page below instead of pushing it
 * down (a dashboard that shouldn't jump on every key): they show while
 * the search has focus, and a press on them keeps it in the field.
 */
export function GlobalSearch({ pathPrefix, inputRef, placeholder, float = false, className }: {
  /** '/simple' or '/room'. */
  pathPrefix: string
  /** The field, for a shortcut that focuses it. */
  inputRef?: Ref<HTMLInputElement>
  placeholder: string
  float?: boolean
  className?: string
}) {
  const navigate = useNavigate()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [focused, setFocused] = useState(false)
  const results = useSearchResults(query)
  // The rows on screen — the last answer stays up while the next one loads, and Enter opens what is seen.
  const hits = results?.hits ?? []
  const active = Math.min(activeIndex, hits.length - 1)
  const shown = !float || focused
  const expanded = shown && query.trim() !== '' && hits.length > 0

  // The highlighted row stays in view as the arrows move it through a long list.
  useEffect(() => {
    if (expanded && active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [expanded, active, listId])

  function open({ module, item }: GlobalSearchHit) {
    navigate(`${pathPrefix}/${module.basePath}/${item.path}`)
    setQuery('')
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (hits.length === 0) return
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex(Math.max(0, Math.min(hits.length - 1, active + step)))
    } else if (event.key === 'Enter') {
      if (active < 0) return
      event.preventDefault()
      open(hits[active])
    } else if (event.key === 'Escape' && query) {
      // Claimed: clearing is this press's whole job (the Escape ladder skips handled keys).
      event.preventDefault()
      setQuery('')
    }
  }

  const panel = (
    <ResultsPanel
      query={query}
      results={results}
      listbox={{ id: listId, activeIndex: active, onHover: setActiveIndex }}
      onOpen={open}
    />
  )

  return (
    <div
      className={cn(float ? 'relative' : 'space-y-3', className)}
      onFocus={() => setFocused(true)}
      // Focus moving between the field and the results (their Quick add) keeps them up.
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
      }}
    >
      <SearchInput
        ref={inputRef}
        placeholder={placeholder}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActiveIndex(0)
        }}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-label="Search everything"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
      />
      {float ? (
        shown &&
        query.trim() !== '' && (
          <div
            className="absolute inset-x-0 top-full z-30 mt-2 rounded-panel shadow-lift"
            // A press on a result mustn't take focus from the field first: the list would close under it.
            onMouseDown={(event) => event.preventDefault()}
          >
            {panel}
          </div>
        )
      ) : (
        panel
      )}
    </div>
  )
}
