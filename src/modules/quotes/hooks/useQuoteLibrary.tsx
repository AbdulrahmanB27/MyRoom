import { useEffect, useRef, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { Button } from '@/design/components'
import { useShortcut } from '@/design/keyboard'
import type { QuoteSort } from '../services/quotes.service'
import { useQuotesOutletContext } from '../views/QuotesLayout'
import { useQuotesRevision, useQuotesService } from './useQuotes'

/**
 * The library as searched, filtered and sorted — Library's list and the
 * full view's wall read the same: the quotes, what can narrow them, and
 * what a search that finds nothing should offer to clear.
 */
export function useQuoteLibrary() {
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

  function clearAll() {
    setSearch('')
    setTheme('')
    setOccasion('')
    setTag('')
    searchRef.current?.focus()
  }

  return {
    quotes,
    refresh,
    revision,
    search,
    setSearch,
    searchRef,
    sort,
    setSort,
    theme,
    setTheme,
    occasion,
    setOccasion,
    tag,
    setTag,
    themes,
    occasions,
    tags,
    narrowed,
    filtering,
    hasLibrary,
    clearAll,
    /** The empty state's words and way out, for the list or wall showing `quotes`. */
    empty: {
      emptyTitle: filtering ? 'No quotes match' : 'Your library is empty',
      emptyDescription: filtering
        ? `Nothing matches ${blocker}.`
        : 'Save the words worth keeping close — they collect here.',
      emptyAction: filtering && (
        <Button size="sm" onClick={clearAll}>
          Clear {cleared}
        </Button>
      ),
    },
  }
}

export type QuoteLibrary = ReturnType<typeof useQuoteLibrary>
