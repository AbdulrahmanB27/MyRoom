import { RotateCcw } from 'lucide-react'
import { IdeaList } from '../components/IdeaList'
import { useIdeasList } from '../hooks/useIdeas'

export function IdeasCompletedView() {
  const { ideas, refresh, service } = useIdeasList({ view: 'completed', sort: 'updated' })
  return (
    <IdeaList
      ideas={ideas}
      onChanged={refresh}
      emptyTitle="Nothing completed yet"
      emptyDescription="Ideas you finish or fully explore will appear here."
      cardActions={(idea) => (
        <button
          type="button"
          data-tip="Reopen as active" data-tip-align="end"
          aria-label="Reopen idea"
          onClick={async () => {
            await service.setStatus(idea.id, 'active')
            refresh()
          }}
          className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
        >
          <RotateCcw className="size-4" />
        </button>
      )}
    />
  )
}
