import { Clock } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { formatDayLabel, todayKey } from '@/core/utils/dates'
import { GroupToggle, ProgressBar, ScrollColumn, SectionHeader } from '@/design/components'
import { ListOrderSwitch } from '../components/ListOrderSwitch'
import { MoveButton } from '../components/MoveButton'
import { TaskList } from '../components/TaskList'
import { useFolderGrouping, useListOrder, useTasksList } from '../hooks/useTasks'
import { isOverdue } from '../services/tasks.service'
import type { ListOrder } from '../settings'

/**
 * What to do today: everything on Today, overdue first — or in your own order, in folders or not. The
 * module's home. As a `column` of its full view it names itself Today (no tab says so there) and its list
 * scrolls on its own under its header.
 */
export function TasksTodayView({ column = false }: { column?: boolean }) {
  const [order, setOrder] = useListOrder('today')
  const [grouped, setGrouped] = useFolderGrouping('today')
  // The list waits for its order and its folders, so it is never shown one way and then the other.
  if (!order || grouped === undefined) return null
  return <TodayList order={order} onOrder={setOrder} grouped={grouped} onGrouped={setGrouped} column={column} />
}

function TodayList({ order, onOrder, grouped, onGrouped, column }: {
  order: ListOrder
  onOrder: (order: ListOrder) => void
  grouped: boolean
  onGrouped: (grouped: boolean) => void
  column: boolean
}) {
  const today = todayKey()
  const manual = order === 'manual'
  const { tasks, refresh, service } = useTasksList({ view: 'today', sort: manual ? 'manual' : undefined })
  // Only for the empty state's hint; refreshed with the list so a move to Later counts at once.
  const later = useTasksList({ view: 'later' })
  const refreshBoth = () => {
    refresh()
    later.refresh()
  }

  // Re-counted whenever the list is re-read: a tick, a move, a quick add.
  const progress = useAsyncValue(() => service.todayProgress(), [service, tasks], { keepPrevious: true })

  const overdue = tasks?.filter((task) => isOverdue(task, today)).length ?? 0
  // One header, as Habits' Today has: the day, how far through it you are, and a bar of it.
  // Nothing to count on an empty day: the empty state says it.
  const counted = progress && progress.total > 0
  const summary = counted
    ? [
        progress.done === progress.total ? `All ${progress.total} done` : `${progress.done} of ${progress.total} done`,
        overdue > 0 && `${overdue} overdue`,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined

  const header = (
    <div className="space-y-3">
      <SectionHeader
        title={column ? 'Today' : formatDayLabel(today)}
        description={column ? [formatDayLabel(today), summary].filter(Boolean).join(' · ') : summary}
        actions={
          <>
            <GroupToggle accent="var(--color-tasks)" value={grouped} onChange={onGrouped} />
            <ListOrderSwitch value={order} onChange={onOrder} natural="Overdue first" list="Today" />
          </>
        }
      />
      {counted && (
        <div className="flex items-center gap-3">
          <ProgressBar
            value={progress.done}
            max={progress.total}
            accent="var(--color-tasks)"
            label="Today's tasks"
            className="flex-1"
          />
          <span className="text-xs font-medium text-ink-soft tabular-nums">
            {Math.round((progress.done / progress.total) * 100)}%
          </span>
        </div>
      )}
    </div>
  )
  const list = (
    <TaskList
      tasks={tasks}
      onChanged={refreshBoth}
      reorderable={manual}
      groupedAs={grouped ? 'today' : undefined}
      // Everything ticked off is a different empty from a day with nothing on it.
      emptyTitle={counted ? 'All done for today' : 'Nothing on today'}
      emptyDescription={
        (later.tasks?.length ?? 0) > 0
          ? 'Add a task above, or bring one over from Later.'
          : 'Add a task above and it shows up here.'
      }
      cardActions={(task) => (
        <MoveButton
          label="Later"
          title={task.dueDate && task.dueDate <= today ? 'Move to Later — its date comes off' : 'Move to Later'}
          icon={Clock}
          onClick={async () => {
            await service.moveToLater(task.id)
            refreshBoth()
          }}
        />
      )}
    />
  )

  if (column) return <ScrollColumn header={header}>{list}</ScrollColumn>
  return (
    <div className="space-y-4">
      {header}
      {list}
    </div>
  )
}
