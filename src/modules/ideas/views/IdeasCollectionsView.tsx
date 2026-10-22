import { ChevronRight, FolderOpen, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, EmptyState, Input, LoadingState } from '@/design/components'
import { IdeaList } from '../components/IdeaList'
import { useIdeasList, useIdeasService } from '../hooks/useIdeas'

function CollectionsIndex() {
  const service = useIdeasService()
  const base = useModuleBasePath('ideas')
  const [name, setName, clearName] = useDraftState('ideas.new-collection', '')
  const [version, setVersion] = useState(0)

  // A new collection joins the grid; the grid never blinks out while it does.
  const collections = useAsyncValue(() => service.listCollections(), [service, version], { keepPrevious: true })
  const counts = useAsyncValue(() => service.collectionCounts(), [service, version], { keepPrevious: true }) ?? {}

  async function create() {
    if (!name.trim()) return
    clearName()
    await service.createCollection(name).catch((error: unknown) => {
      setName((current) => (current.trim() ? current : name))
      throw error
    })
    setVersion((v) => v + 1)
  }

  return (
    <div className="space-y-4">
      {collections === undefined ? (
        <LoadingState />
      ) : collections.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          accent="var(--color-ideas)"
          title="No collections yet"
          description="Group related ideas into collections when you need broader structure."
        />
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {collections.map((collection) => (
            <Link
              key={collection.id}
              to={`${base}/collections/${collection.id}`}
              className="flex items-center gap-3 rounded-panel border border-line bg-surface px-4 py-3 transition-colors duration-150 hover:border-line-strong"
            >
              <FolderOpen className="size-4 shrink-0" style={{ color: 'var(--color-ideas)' }} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{collection.name}</span>
              <span className="shrink-0 text-xs text-ink-faint tabular-nums">
                {counts[collection.id] ?? 0} {(counts[collection.id] ?? 0) === 1 ? 'idea' : 'ideas'}
              </span>
            </Link>
          ))}
        </div>
      )}
      {/* The collections lead; making another is the quiet row under them. */}
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void create()
        }}
      >
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="New collection"
          aria-label="New collection name"
        />
        <Button type="submit" disabled={!name.trim()} className="shrink-0">
          <Plus className="size-4" /> Create
        </Button>
      </form>
    </div>
  )
}

function CollectionDetail({ collectionId }: { collectionId: string }) {
  const service = useIdeasService()
  const base = useModuleBasePath('ideas')
  const collection = useAsyncValue(() => service.getCollection(collectionId), [service, collectionId])
  const { ideas, refresh } = useIdeasList({ view: 'all', collectionId })

  return (
    <div className="space-y-4">
      {/* Where you are, and the way back up: Collections › this one. */}
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm">
        <Link
          to={`${base}/collections`}
          className="-ml-1.5 shrink-0 rounded-control px-1.5 py-1 text-ink-soft transition-colors duration-150 hover:text-ink pointer-coarse:py-2.5"
        >
          Collections
        </Link>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-faint" />
        <h2 aria-current="page" className="min-w-0 truncate font-medium text-ink">
          {collection?.name ?? '…'}
        </h2>
      </nav>
      <IdeaList
        ideas={ideas}
        onChanged={refresh}
        showStatus
        emptyTitle="Nothing in this collection"
        emptyDescription="Assign ideas to this collection from their detail view."
      />
    </div>
  )
}

export function IdeasCollectionsView() {
  const { collectionId } = useParams()
  // Keyed, so another collection never shows the last one's ideas while its own load.
  return collectionId ? <CollectionDetail key={collectionId} collectionId={collectionId} /> : <CollectionsIndex />
}
