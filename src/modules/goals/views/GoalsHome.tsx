import { Target } from 'lucide-react'
import { EmptyState, Tag } from '@/design/components'

const PLANNED_VIEWS = ['Active Goals', 'Roadmaps', 'Completed', 'Archived']

export function GoalsHome() {
  return (
    <div className="space-y-4">
      <EmptyState
        icon={Target}
        accent="var(--color-goals)"
        title="Goals"
        description="Long-range goals with visible next milestones. The full roadmap experience arrives in Phase 5."
      />
      <div className="flex flex-wrap justify-center gap-2">
        {PLANNED_VIEWS.map((view) => (
          <Tag key={view}>{view}</Tag>
        ))}
      </div>
    </div>
  )
}
