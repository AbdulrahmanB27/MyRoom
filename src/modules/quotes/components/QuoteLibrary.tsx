import { SearchInput, Select } from '@/design/components'
import { cn } from '@/design/cn'
import { comboAria } from '@/design/keyboard'
import type { QuoteLibrary } from '../hooks/useQuoteLibrary'
import type { QuoteSort } from '../services/quotes.service'

const sortLabels: Record<QuoteSort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  updated: 'Recently updated',
  author: 'By author',
}

/** Search and sort, one row. */
export function LibrarySearch({ library, className }: { library: QuoteLibrary; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <SearchInput
        ref={library.searchRef}
        aria-keyshortcuts={comboAria('/')}
        placeholder="Search quotes"
        value={library.search}
        onChange={(event) => library.setSearch(event.target.value)}
        className="min-w-0 flex-1"
      />
      <Select
        aria-label="Sort quotes"
        value={library.sort}
        onChange={(event) => library.setSort(event.target.value as QuoteSort)}
        className="shrink-0"
      >
        {Object.entries(sortLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
    </div>
  )
}

/** Theme, occasion and tag as menus — those the library has. */
export function LibraryFilterMenus({ library }: { library: QuoteLibrary }) {
  const { themes, occasions, tags } = library
  if (themes.length === 0 && occasions.length === 0 && tags.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {themes.length > 0 && (
        <Select
          aria-label="Filter by theme"
          value={library.theme}
          onChange={(event) => library.setTheme(event.target.value)}
        >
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
          value={library.occasion}
          onChange={(event) => library.setOccasion(event.target.value)}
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
        <Select aria-label="Filter by tag" value={library.tag} onChange={(event) => library.setTag(event.target.value)}>
          <option value="">All tags</option>
          {tags.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
      )}
    </div>
  )
}
