import { Lightbulb } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState } from '@/design/components'
import { IdeaCard } from './IdeaCard'
import type { Idea } from '../schema'

export interface IdeaListProps {
  ideas: Idea[] | undefined
  onChanged: () => void
  emptyTitle: string
  emptyDescription: string
  showStatus?: boolean
  cardActions?: (idea: Idea) => ReactNode
}

export function IdeaList({ ideas, onChanged, emptyTitle, emptyDescription, showStatus, cardActions }: IdeaListProps) {
  if (ideas === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (ideas.length === 0) {
    return (
      <EmptyState icon={Lightbulb} accent="var(--color-ideas)" title={emptyTitle} description={emptyDescription} />
    )
  }
  return (
    <div className="space-y-3">
      {ideas.map((idea) => (
        <IdeaCard
          key={idea.id}
          idea={idea}
          onChanged={onChanged}
          showStatus={showStatus}
          actions={cardActions?.(idea)}
        />
      ))}
    </div>
  )
}
