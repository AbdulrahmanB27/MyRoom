import { ListTodo } from 'lucide-react'
import { EmptyState, Tag } from '@/design/components'

const PLANNED_VIEWS = ['Inbox', 'Today', 'Projects', 'All Tasks', 'Completed', 'Archived']

export function TasksHome() {
  return (
    <div className="space-y-4">
      <EmptyState
        icon={ListTodo}
        accent="var(--color-tasks)"
        title="Tasks"
        description="Capture first. Focus next. The full task and project experience arrives in Phase 4."
      />
      <div className="flex flex-wrap justify-center gap-2">
        {PLANNED_VIEWS.map((view) => (
          <Tag key={view}>{view}</Tag>
        ))}
      </div>
    </div>
  )
}
