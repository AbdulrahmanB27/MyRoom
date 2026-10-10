import { ArrowUpRight } from 'lucide-react'
import { useEffect } from 'react'
import { IdeaList } from '../components/IdeaList'
import { useIdeasList } from '../hooks/useIdeas'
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
        <button
          type="button"
          data-tip="Mark active — you're working on it" data-tip-align="end"
          aria-label="Mark idea active"
          onClick={async () => {
            await service.setStatus(idea.id, 'active')
            refresh()
          }}
          className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
        >
          <ArrowUpRight className="size-4" />
        </button>
      )}
    />
  )
}
