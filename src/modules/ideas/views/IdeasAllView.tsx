import { useRef, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { SearchInput } from '@/design/components'
import { comboAria, useShortcut } from '@/design/keyboard'
import { IdeaFilters, type IdeaFilterValue } from '../components/IdeaFilters'
import { IdeaList } from '../components/IdeaList'
import { useIdeasList, useIdeasService } from '../hooks/useIdeas'

/** Master list of non-completed, non-archived ideas. Search lives here. */
export function IdeasAllView() {
  const service = useIdeasService()
  const [search, setSearch] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  useShortcut('/', () => searchRef.current?.focus(), { label: 'Search ideas', scope: 'view' })
  const [filters, setFilters] = useState<IdeaFilterValue>({ category: '', tag: '', sort: 'newest' })

  const categories = useAsyncValue(() => service.listCategories(), [service]) ?? []
  const tags = useAsyncValue(() => service.listTags(), [service]) ?? []

  const { ideas, refresh } = useIdeasList({
    view: 'all',
    search: search || undefined,
    category: filters.category || undefined,
    tag: filters.tag || undefined,
    sort: filters.sort,
  })

  const filtering = Boolean(search || filters.category || filters.tag)

  return (
    <div className="space-y-4">
      <SearchInput
        ref={searchRef}
        aria-keyshortcuts={comboAria('/')}
        placeholder="Search ideas — title, notes, tags, category"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <IdeaFilters categories={categories} tags={tags} value={filters} onChange={setFilters} />
      <IdeaList
        ideas={ideas}
        onChanged={refresh}
        showStatus
        emptyTitle={filtering ? 'No ideas match' : 'Your idea library is empty'}
        emptyDescription={
          filtering
            ? 'Try a different search or clear the filters.'
            : 'Ideas you capture will show up here as your library grows.'
        }
      />
    </div>
  )
}
