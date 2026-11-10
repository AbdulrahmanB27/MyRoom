import { useRef, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { Button, SearchInput } from '@/design/components'
import { comboAria, useShortcut } from '@/design/keyboard'
import { GroupToggle } from '../components/GroupToggle'
import { IdeaFilters, IdeaSortSelect, type IdeaFilterValue } from '../components/IdeaFilters'
import { IdeaList } from '../components/IdeaList'
import { useFolderGrouping, useIdeasList, useIdeasService } from '../hooks/useIdeas'

/** Master list of non-completed, non-archived ideas — in folders, if you like. Search lives here. */
export function IdeasAllView() {
  const service = useIdeasService()
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  useShortcut('/', () => searchRef.current?.focus(), { label: 'Search ideas', scope: 'view' })
  const [filters, setFilters] = useState<IdeaFilterValue>({ category: '', tag: '', sort: 'newest' })
  const [grouped, setGrouped] = useFolderGrouping('all')

  const categories = useAsyncValue(() => service.listCategories(), [service], { keepPrevious: true }) ?? []
  const tags = useAsyncValue(() => service.listTags(), [service], { keepPrevious: true }) ?? []

  const { ideas, refresh } = useIdeasList({
    view: 'all',
    search: search || undefined,
    category: filters.category || undefined,
    tag: filters.tag || undefined,
    sort: filters.sort,
  })

  const narrowed = Boolean(filters.category || filters.tag)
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
  if (!hasLibrary && (filtering || (ideas !== undefined && ideas.length > 0))) setHasLibrary(true)

  function clearAll() {
    setSearch('')
    setFilters({ category: '', tag: '', sort: filters.sort })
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
              placeholder="Search ideas"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="min-w-0 flex-1"
            />
            <IdeaSortSelect value={filters} onChange={setFilters} />
            {grouped !== undefined && <GroupToggle value={grouped} onChange={setGrouped} />}
          </div>
          <IdeaFilters categories={categories} tags={tags} value={filters} onChange={setFilters} />
        </>
      )}
      {/* The list waits for its folders setting, so it is never shown one way and then the other. */}
      {grouped !== undefined && (
        <IdeaList
          ideas={ideas}
          onChanged={refresh}
          showStatus
          groupedAs={grouped ? 'all' : undefined}
          expandAll={filtering}
          emptyTitle={filtering ? 'No ideas match' : 'Your idea library is empty'}
          emptyDescription={
            filtering
              ? `Nothing matches ${blocker}.`
              : 'Ideas you capture will show up here as your library grows.'
          }
          emptyAction={
            filtering && (
              <Button size="sm" onClick={clearAll}>
                Clear {cleared}
              </Button>
            )
          }
        />
      )}
    </div>
  )
}
