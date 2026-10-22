import { Lightbulb } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState, LoadingState } from '@/design/components'
import { IdeaCard } from './IdeaCard'
import type { Idea } from '../schema'

export interface IdeaListProps {
  ideas: Idea[] | undefined
  onChanged: () => void
  emptyTitle: string
  emptyDescription: string
  /** A way out of the empty state (clearing a search that found nothing). */
  emptyAction?: ReactNode
  showStatus?: boolean
  cardActions?: (idea: Idea) => ReactNode
  onStarToggled?: (idea: Idea) => void
}

export function IdeaList({
  ideas,
  onChanged,
  emptyTitle,
  emptyDescription,
  emptyAction,
  showStatus,
  cardActions,
  onStarToggled,
}: IdeaListProps) {
  if (ideas === undefined) return <LoadingState />
  if (ideas.length === 0) {
    return (
      <EmptyState
        icon={Lightbulb}
        accent="var(--color-ideas)"
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    )
  }
  return (
    <div className="space-y-2">
      {ideas.map((idea) => (
        <IdeaCard
          key={idea.id}
          idea={idea}
          onChanged={onChanged}
          showStatus={showStatus}
          actions={cardActions?.(idea)}
          onStarToggled={onStarToggled}
        />
      ))}
    </div>
  )
}
