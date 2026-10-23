import { useEffect, useRef, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { Button, SearchInput, Select } from '@/design/components'
import { comboAria, useShortcut } from '@/design/keyboard'
import { QuoteList } from '../components/QuoteList'
import { useQuotesRevision, useQuotesService } from '../hooks/useQuotes'
import { useQuotesOutletContext } from './QuotesLayout'
import type { QuoteSort } from '../services/quotes.service'

const sortLabels: Record<QuoteSort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  updated: 'Recently updated',
  author: 'By author',
}

export function QuotesLibraryView() {
  const service = useQuotesService()
  const { savedAt } = useQuotesOutletContext()
  const { revision, refresh } = useQuotesRevision()
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  useShortcut('/', () => searchRef.current?.focus(), { label: 'Search quotes', scope: 'view' })
  const [theme, setTheme] = useState('')
  const [occasion, setOccasion] = useState('')
  const [tag, setTag] = useState('')
  const [sort, setSort] = useState<QuoteSort>('newest')

  useEffect(() => {
    if (savedAt > 0) refresh()
  }, [savedAt, refresh])

  // Every load keeps its last value while it reloads: hearting a quote or typing a
  // search never blinks the list (or the filter menus) out to Loading.
  const keep = { keepPrevious: true }
  const themes = useAsyncValue(() => service.listThemes(), [service, revision], keep) ?? []
  const occasions = useAsyncValue(() => service.listOccasions(), [service, revision], keep) ?? []
  const tags = useAsyncValue(() => service.listTags(), [service, revision], keep) ?? []
  const quotes = useAsyncValue(
    () =>
      service.listQuotes({
        view: 'library',
        search: search || undefined,
        theme: theme || undefined,
        occasion: occasion || undefined,
        tag: tag || undefined,
        sort,
      }),
    [service, revision, search, theme, occasion, tag, sort],
    keep,
  )

  const narrowed = Boolean(theme || occasion || tag)
  const filtering = Boolean(search) || narrowed
  // A search that finds nothing says what is in the way, and offers to clear just that.
  const [blocker, cleared] =
    search && narrowed
      ? ['that search with these filters', 'search and filters']
      : search
        ? ['that search', 'search']
        : ['these filters', 'filters']
  // An empty library is just its empty state — nothing to search or sort yet. Once there
  // is something, the search row stays put (a search that finds nothing keeps its field).
  const [hasLibrary, setHasLibrary] = useState(false)
  if (!hasLibrary && (filtering || (quotes !== undefined && quotes.length > 0))) setHasLibrary(true)
  const hasFilters = themes.length > 0 || occasions.length > 0 || tags.length > 0

  function clearAll() {
    setSearch('')
    setTheme('')
    setOccasion('')
    setTag('')
    searchRef.current?.focus()
  }

  return (
    <div className="space-y-4">
      {hasLibrary && (
        <>
          <div className="flex items-center gap-2">
            <SearchInput
              ref={searchRef}
              aria-keyshortcuts={comboAria('/')}
              placeholder="Search quotes"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="min-w-0 flex-1"
            />
            <Select
              aria-label="Sort quotes"
              value={sort}
              onChange={(event) => setSort(event.target.value as QuoteSort)}
              className="shrink-0"
            >
              {Object.entries(sortLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          {hasFilters && (
            <div className="flex flex-wrap items-center gap-2">
              {themes.length > 0 && (
                <Select aria-label="Filter by theme" value={theme} onChange={(event) => setTheme(event.target.value)}>
                  <option value="">All themes</option>
                  {themes.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              )}
              {occasions.length > 0 && (
                <Select
                  aria-label="Filter by occasion"
                  value={occasion}
                  onChange={(event) => setOccasion(event.target.value)}
                >
                  <option value="">All occasions</option>
                  {occasions.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              )}
              {tags.length > 0 && (
                <Select aria-label="Filter by tag" value={tag} onChange={(event) => setTag(event.target.value)}>
                  <option value="">All tags</option>
                  {tags.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          )}
        </>
      )}
      <QuoteList
        quotes={quotes}
        onChanged={refresh}
        emptyTitle={filtering ? 'No quotes match' : 'Your library is empty'}
        emptyDescription={
          filtering
            ? `Nothing matches ${blocker}.`
            : 'Save the words worth keeping close — they collect here.'
        }
        emptyAction={
          filtering && (
            <Button size="sm" onClick={clearAll}>
              Clear {cleared}
            </Button>
          )
        }
      />
    </div>
  )
}
