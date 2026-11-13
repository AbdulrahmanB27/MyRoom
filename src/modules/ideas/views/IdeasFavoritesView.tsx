import { showToast } from '@/design/toasts'
import { GroupToggle, ScrollColumn, SectionHeader } from '@/design/components'
import { IdeaList } from '../components/IdeaList'
import { ideasChanged, useFolderGrouping, useIdeasList } from '../hooks/useIdeas'
import { toastTitle } from '../utils/toastTitle'

/**
 * The starred ideas, in folders if you like. The route and the setting keep the old 'favorites' id, so
 * links and settings still work. As a `column` of the full view it names itself Starred and its list
 * scrolls on its own.
 */
export function IdeasFavoritesView({ column = false }: { column?: boolean }) {
  const { ideas, refresh, service } = useIdeasList({ view: 'favorites', sort: 'updated' })
  const [grouped, setGrouped] = useFolderGrouping('starred')
  // The list waits for its folders setting, so it is never shown one way and then the other.
  if (grouped === undefined) return null
  const count = ideas?.length ?? 0
  const toggle = <GroupToggle accent="var(--color-ideas)" value={grouped} onChange={setGrouped} />
  const list = (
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
  )

  if (column) {
    return (
      <ScrollColumn
        header={
          <SectionHeader
            title="Starred"
            description={count > 0 ? `${count} starred` : undefined}
            actions={count > 0 && toggle}
          />
        }
      >
        {list}
      </ScrollColumn>
    )
  }
  return (
    <div className="space-y-4">
      {count > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">{count} starred</p>
          {toggle}
        </div>
      )}
      {list}
    </div>
  )
}
