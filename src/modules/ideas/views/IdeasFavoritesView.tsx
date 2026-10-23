import { showToast } from '@/design/toasts'
import { IdeaList } from '../components/IdeaList'
import { ideasChanged, useIdeasList } from '../hooks/useIdeas'
import { toastTitle } from '../utils/toastTitle'

/** The starred ideas. The route and the setting keep the old 'favorites' id, so links and settings still work. */
export function IdeasFavoritesView() {
  const { ideas, refresh, service } = useIdeasList({ view: 'favorites', sort: 'updated' })
  return (
    <IdeaList
      ideas={ideas}
      onChanged={refresh}
      showStatus
      emptyTitle="No starred ideas"
      emptyDescription="Star your most valuable ideas to keep them here."
      onStarToggled={(idea) => {
        // Unstarring takes it off this list: say so, with a way back.
        if (idea.pinned) return
        showToast({
          message: `Unstarred ${toastTitle(idea.title)}`,
          action: {
            label: 'Undo',
            run: async () => {
              await service.setPinned(idea.id, true)
              ideasChanged()
            },
          },
        })
      }}
    />
  )
}
