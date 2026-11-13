import { Archive } from 'lucide-react'
import { useEffect } from 'react'
import { Button, IconButton, GroupToggle, ScrollColumn, SectionHeader } from '@/design/components'
import { showToast } from '@/design/toasts'
import { IdeaList } from '../components/IdeaList'
import { ideasChanged, useFolderGrouping, useIdeasList } from '../hooks/useIdeas'
import { toastTitle } from '../utils/toastTitle'
import { useIdeasOutletContext } from './IdeasLayout'

/**
 * Fresh captures land here. Triage: organize, activate, or archive — in folders, if you like. As a `column`
 * of the full view it names itself Inbox (no tab says so there) and its list scrolls on its own.
 */
export function IdeasInboxView({ column = false }: { column?: boolean }) {
  const { ideas, refresh, service } = useIdeasList({ view: 'inbox' })
  const { capturedAt } = useIdeasOutletContext()
  const [grouped, setGrouped] = useFolderGrouping('inbox')

  useEffect(() => {
    if (capturedAt > 0) refresh()
  }, [capturedAt, refresh])

  // The list waits for its folders setting, so it is never shown one way and then the other.
  if (grouped === undefined) return null
  const count = ideas?.length ?? 0
  const toggle = <GroupToggle accent="var(--color-ideas)" value={grouped} onChange={setGrouped} />
  const list = (
    <IdeaList
      ideas={ideas}
      onChanged={refresh}
      groupedAs={grouped ? 'inbox' : undefined}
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

  if (column) {
    return (
      <ScrollColumn
        header={
          <SectionHeader
            title="Inbox"
            description={count > 0 ? `${count} to sort` : undefined}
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
      {/* The tab above already says Inbox: just what is waiting, and the folders. Nothing to group in an empty one. */}
      {count > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">{count} to sort</p>
          {toggle}
        </div>
      )}
      {list}
    </div>
  )
}
