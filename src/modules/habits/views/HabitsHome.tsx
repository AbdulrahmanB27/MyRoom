import { CalendarCheck } from 'lucide-react'
import { EmptyState, Tag } from '@/design/components'

const PLANNED_VIEWS = ['Today', 'Calendar', 'Habits', 'Trends', 'Notes']

export function HabitsHome() {
  return (
    <div className="space-y-4">
      <EmptyState
        icon={CalendarCheck}
        accent="var(--color-habits)"
        title="Habits & Day Tracker"
        description="Track habits and how each day went. The full tracking experience arrives in Phase 3."
      />
      <div className="flex flex-wrap justify-center gap-2">
        {PLANNED_VIEWS.map((view) => (
          <Tag key={view}>{view}</Tag>
        ))}
      </div>
    </div>
  )
}
