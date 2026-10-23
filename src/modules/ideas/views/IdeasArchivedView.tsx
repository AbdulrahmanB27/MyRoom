import { ArchiveRestore, Trash2 } from 'lucide-react'
import { IconButton } from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { showToast } from '@/design/toasts'
import { IdeaList } from '../components/IdeaList'
import { ideasChanged, useIdeasList } from '../hooks/useIdeas'
import { toastTitle } from '../utils/toastTitle'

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
          <IconButton
            size="sm"
            label="Restore idea"
            data-tip="Restore from the archive"
            tipAlign="end"
            onClick={async () => {
              await service.restoreIdea(idea.id)
              refresh()
              showToast({
                message: `Restored ${toastTitle(idea.title)}`,
                action: {
                  label: 'Undo',
                  run: async () => {
                    await service.archiveIdea(idea.id, idea.archivedAt)
                    ideasChanged()
                  },
                },
              })
            }}
          >
            <ArchiveRestore className="size-4" />
          </IconButton>
          <IconButton
            size="sm"
            tone="danger"
            label="Delete idea permanently"
            data-tip="Delete permanently — can't be undone"
            tipAlign="end"
            onClick={async () => {
              const yes = await confirmAction({
                title: `Delete "${idea.title}" for good?`,
                message: "This can't be undone.",
                confirmLabel: 'Delete',
                tone: 'danger',
              })
              if (yes) {
                await service.deleteIdea(idea.id)
                refresh()
              }
            }}
          >
            <Trash2 className="size-4" />
          </IconButton>
        </>
      )}
    />
  )
}
