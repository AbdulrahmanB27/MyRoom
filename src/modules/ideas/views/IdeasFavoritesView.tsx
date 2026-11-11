import { showToast } from '@/design/toasts'
import { GroupToggle } from '@/design/components'
import { IdeaList } from '../components/IdeaList'
import { ideasChanged, useFolderGrouping, useIdeasList } from '../hooks/useIdeas'
import { toastTitle } from '../utils/toastTitle'

/**
 * The starred ideas, in folders if you like. The route and the setting keep the old 'favorites' id, so
 * links and settings still work.
 */
export function IdeasFavoritesView() {
  const { ideas, refresh, service } = useIdeasList({ view: 'favorites', sort: 'updated' })
  const [grouped, setGrouped] = useFolderGrouping('starred')
  // The list waits for its folders setting, so it is never shown one way and then the other.
  if (grouped === undefined) return null
  return (
    <div className="space-y-4">
      {(ideas?.length ?? 0) > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">{ideas!.length} starred</p>
          <GroupToggle accent="var(--color-ideas)" value={grouped} onChange={setGrouped} />
        </div>
      )}
      <IdeaList
        ideas={ideas}
        onChanged={refresh}
        showStatus
        groupedAs={grouped ? 'starred' : undefined}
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
    </div>
  )
}
