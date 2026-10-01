import { useEffect, useRef, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { SearchInput, Select } from '@/design/components'
import { comboAria, useShortcut } from '@/design/keyboard'
import { QuoteList } from '../components/QuoteList'
import { useQuotesService } from '../hooks/useQuotes'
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
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  useShortcut('/', () => searchRef.current?.focus(), { label: 'Search quotes', scope: 'view' })
  const [theme, setTheme] = useState('')
  const [occasion, setOccasion] = useState('')
  const [tag, setTag] = useState('')
  const [sort, setSort] = useState<QuoteSort>('newest')

  useEffect(() => {
    if (savedAt > 0) refresh()
  }, [savedAt])

  const themes = useAsyncValue(() => service.listThemes(), [service, version]) ?? []
  const occasions = useAsyncValue(() => service.listOccasions(), [service, version]) ?? []
  const tags = useAsyncValue(() => service.listTags(), [service, version]) ?? []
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
    [service, version, search, theme, occasion, tag, sort],
  )

  const filtering = Boolean(search || theme || occasion || tag)

  return (
    <div className="space-y-4">
      <SearchInput
        ref={searchRef}
        aria-keyshortcuts={comboAria('/')}
        placeholder="Search quotes — words, author, source, theme, tags"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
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
        <Select
          aria-label="Sort quotes"
          value={sort}
          onChange={(event) => setSort(event.target.value as QuoteSort)}
          className="ml-auto"
        >
          {Object.entries(sortLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      <QuoteList
        quotes={quotes}
        onChanged={refresh}
        emptyTitle={filtering ? 'No quotes match' : 'Your library is empty'}
        emptyDescription={
          filtering
            ? 'Try a different search or clear the filters.'
            : 'Save the words worth keeping close — they collect here.'
        }
      />
    </div>
  )
}
