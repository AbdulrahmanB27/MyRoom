import { Lightbulb } from 'lucide-react'
import { EmptyState, Tag } from '@/design/components'

const PLANNED_VIEWS = ['Inbox', 'All Ideas', 'Collections', 'Favorites', 'Archived', 'Completed']

export function IdeasHome() {
  return (
    <div className="space-y-4">
      <EmptyState
        icon={Lightbulb}
        accent="var(--color-ideas)"
        title="Ideas"
        description="Capture sparks before they fade. The full capture, organize, and review experience arrives in Phase 2."
      />
      <div className="flex flex-wrap justify-center gap-2">
        {PLANNED_VIEWS.map((view) => (
          <Tag key={view}>{view}</Tag>
        ))}
      </div>
    </div>
  )
}
