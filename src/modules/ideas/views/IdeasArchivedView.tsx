import { ArchiveRestore, Trash2 } from 'lucide-react'
import { IconButton } from '@/design/components'
import { showToast } from '@/design/toasts'
import { IdeaList } from '../components/IdeaList'
import { confirmDeleteIdea } from '../components/menu'
import { ideasChanged, useIdeasList } from '../hooks/useIdeas'
import { toastTitle } from '../utils/toastTitle'

/** The archive: each idea restored or deleted from its row, so its rows have no "⋯" menu. */
export function IdeasArchivedView() {
  const { ideas, refresh, service } = useIdeasList({ view: 'archived', sort: 'updated' })
  return (
    <IdeaList
      ideas={ideas}
      onChanged={refresh}
      menu={false}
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
            label="Delete idea"
            data-tip="Delete for good — asks first"
            tipAlign="end"
            onClick={async () => {
              if (!(await confirmDeleteIdea(idea.title))) return
              await service.deleteIdea(idea.id)
              refresh()
            }}
          >
            <Trash2 className="size-4" />
          </IconButton>
        </>
      )}
    />
  )
}
