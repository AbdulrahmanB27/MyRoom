import { RotateCcw } from 'lucide-react'
import { IconButton } from '@/design/components'
import { showToast } from '@/design/toasts'
import { IdeaList } from '../components/IdeaList'
import { ideasChanged, useIdeasList } from '../hooks/useIdeas'
import { toastTitle } from '../utils/toastTitle'

export function IdeasCompletedView() {
  const { ideas, refresh, service } = useIdeasList({ view: 'completed', sort: 'updated' })
  return (
    <IdeaList
      ideas={ideas}
      onChanged={refresh}
      emptyTitle="Nothing completed yet"
      emptyDescription="Ideas you finish or fully explore will appear here."
      cardActions={(idea) => (
        <IconButton
          size="sm"
          label="Reopen idea"
          data-tip="Reopen as active"
          tipAlign="end"
          onClick={async () => {
            await service.setStatus(idea.id, 'active')
            refresh()
            showToast({
              message: `Reopened ${toastTitle(idea.title)}`,
              action: {
                label: 'Undo',
                run: async () => {
                  // Back to done on the day it was done, not today.
                  await service.setStatus(idea.id, 'completed', idea.completedAt)
                  ideasChanged()
                },
              },
            })
          }}
        >
          <RotateCcw className="size-4" />
        </IconButton>
      )}
    />
  )
}
