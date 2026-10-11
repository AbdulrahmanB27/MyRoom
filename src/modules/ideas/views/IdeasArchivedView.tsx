import { ArchiveRestore, Trash2 } from 'lucide-react'
import { IdeaList } from '../components/IdeaList'
import { useIdeasList } from '../hooks/useIdeas'
import { confirmAction } from '@/design/dialogs'

export function IdeasArchivedView() {
  const { ideas, refresh, service } = useIdeasList({ view: 'archived', sort: 'updated' })
  return (
    <IdeaList
      ideas={ideas}
      onChanged={refresh}
      emptyTitle="Nothing archived"
      emptyDescription="Archived ideas stay preserved here without cluttering your active views."
      cardActions={(idea) => (
        <>
          <button
            type="button"
            data-tip="Restore from the archive" data-tip-align="end"
            aria-label="Restore idea"
            onClick={async () => {
              await service.restoreIdea(idea.id)
              refresh()
            }}
            className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
          >
            <ArchiveRestore className="size-4" />
          </button>
          <button
            type="button"
            data-tip="Delete permanently — can't be undone" data-tip-align="end"
            aria-label="Delete idea permanently"
            onClick={async () => {
              const yes = await confirmAction({
                title: `Delete "${idea.title}" for good?`,
                message: "This can't be undone.",
                confirmLabel: 'Delete',
              })
              if (yes) {
                await service.deleteIdea(idea.id)
                refresh()
              }
            }}
            className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-[color:var(--color-quotes)]"
          >
            <Trash2 className="size-4" />
          </button>
        </>
      )}
    />
  )
}
