import { Clock } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { formatDayLabel, todayKey } from '@/core/utils/dates'
import { ProgressBar, SectionHeader } from '@/design/components'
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

  // Re-counted whenever the list is re-read: a tick, a move, a quick add.
  const progress = useAsyncValue(() => service.todayProgress(), [service, tasks], { keepPrevious: true })

  const overdue = tasks?.filter((task) => isOverdue(task, today)).length ?? 0
  // Nothing to count on an empty day: the empty state says it.
  const summary = tasks?.length ? `${tasks.length} to do${overdue > 0 ? ` · ${overdue} overdue` : ''}` : undefined

  return (
    <div className="space-y-4">
      <SectionHeader title={formatDayLabel(today)} description={summary} />
      {progress && progress.total > 0 && <TodayProgressBar done={progress.done} total={progress.total} />}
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

/** How far through today's tasks you are: finished today against everything today held. */
function TodayProgressBar({ done, total }: { done: number; total: number }) {
  const pct = Math.round((done / total) * 100)
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-xs text-ink-soft">
        <span>{done === total ? 'All done for today' : `${done} of ${total} done today`}</span>
        <span className="font-medium tabular-nums">{pct}%</span>
      </div>
      <ProgressBar value={done} max={total} accent="var(--color-tasks)" label="Today's tasks" />
    </div>
  )
}
