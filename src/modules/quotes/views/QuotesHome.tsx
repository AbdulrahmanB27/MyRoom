import { Quote } from 'lucide-react'
import { EmptyState, Tag } from '@/design/components'

const PLANNED_VIEWS = ['Library', 'Themes', 'Favorites', 'Random', 'Archived']

export function QuotesHome() {
  return (
    <div className="space-y-4">
      <EmptyState
        icon={Quote}
        accent="var(--color-quotes)"
        title="Quotes"
        description="Words worth keeping close. The full library and surfacing experience arrives in Phase 6."
      />
      <div className="flex flex-wrap justify-center gap-2">
        {PLANNED_VIEWS.map((view) => (
          <Tag key={view}>{view}</Tag>
        ))}
      </div>
    </div>
  )
}
