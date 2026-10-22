import { Archive } from 'lucide-react'
import { useEffect } from 'react'
import { Button, IconButton } from '@/design/components'
import { showToast } from '@/design/toasts'
import { IdeaList } from '../components/IdeaList'
import { ideasChanged, useIdeasList } from '../hooks/useIdeas'
import { toastTitle } from '../utils/toastTitle'
import { useIdeasOutletContext } from './IdeasLayout'

/** Fresh captures land here. Triage: organize, activate, or archive. */
export function IdeasInboxView() {
  const { ideas, refresh, service } = useIdeasList({ view: 'inbox' })
  const { capturedAt } = useIdeasOutletContext()

  useEffect(() => {
    if (capturedAt > 0) refresh()
  }, [capturedAt, refresh])

  return (
    <IdeaList
      ideas={ideas}
      onChanged={refresh}
      emptyTitle="Capture your first idea"
      emptyDescription="Type a thought above and press Enter. Organize it later — capture always comes first."
      cardActions={(idea) => (
        // Both take the idea off the inbox, so each says so with a way back.
        <>
          <Button
            size="sm"
            variant="ghost"
            data-tip="Mark it active — you're working on it"
            data-tip-align="end"
            className="pointer-coarse:min-h-10"
            onClick={async () => {
              await service.setStatus(idea.id, 'active')
              refresh()
              showToast({
                message: `Activated ${toastTitle(idea.title)}`,
                action: {
                  label: 'Undo',
                  run: async () => {
                    await service.setStatus(idea.id, 'inbox')
                    ideasChanged()
                  },
                },
              })
            }}
          >
            Activate
          </Button>
          <IconButton
            size="sm"
            label="Archive idea"
            data-tip="Archive — off the inbox, never deleted"
            tipAlign="end"
            onClick={async () => {
              await service.archiveIdea(idea.id)
              refresh()
              showToast({
                message: `Archived ${toastTitle(idea.title)}`,
                action: {
                  label: 'Undo',
                  run: async () => {
                    await service.restoreIdea(idea.id)
                    ideasChanged()
                  },
                },
              })
            }}
          >
            <Archive className="size-4" />
          </IconButton>
        </>
      )}
    />
  )
}
