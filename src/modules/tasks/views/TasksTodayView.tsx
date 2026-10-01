import { Clock } from 'lucide-react'
import { formatDayLabel, todayKey } from '@/core/utils/dates'
import { SectionHeader } from '@/design/components'
import { MoveButton } from '../components/MoveButton'
import { TaskList } from '../components/TaskList'
import { useTasksList } from '../hooks/useTasks'
import { isOverdue } from '../services/tasks.service'

/** What to do today: everything on Today, overdue first. The module's home. */
export function TasksTodayView() {
  const today = todayKey()
  const { tasks, refresh, service } = useTasksList({ view: 'today' })
  // Only for the empty state's hint; refreshed with the list so a move to Later counts at once.
  const later = useTasksList({ view: 'later' })
  const refreshBoth = () => {
    refresh()
    later.refresh()
  }

  const overdue = tasks?.filter((task) => isOverdue(task, today)).length ?? 0
  // Nothing to count on an empty day: the empty state says it.
  const summary = tasks?.length ? `${tasks.length} to do${overdue > 0 ? ` · ${overdue} overdue` : ''}` : undefined

  return (
    <div className="space-y-4">
      <SectionHeader title={formatDayLabel(today)} description={summary} />
      <TaskList
        tasks={tasks}
        onChanged={refreshBoth}
        emptyTitle="Nothing on today"
        emptyDescription={
          (later.tasks?.length ?? 0) > 0
            ? 'Add a task above, or bring one over from Later.'
            : 'Add a task above and it shows up here.'
        }
        cardActions={(task) => (
          <MoveButton
            label="Later"
            title={task.dueDate && task.dueDate <= today ? 'Push to tomorrow' : 'Move to Later'}
            icon={Clock}
            onClick={async () => {
              await service.moveToLater(task.id)
              refreshBoth()
            }}
          />
        )}
      />
    </div>
  )
}
