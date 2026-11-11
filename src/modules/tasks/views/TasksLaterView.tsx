import { GroupToggle } from '@/design/components'
import { Sun } from 'lucide-react'
import { ListOrderSwitch } from '../components/ListOrderSwitch'
import { MoveButton } from '../components/MoveButton'
import { TaskList } from '../components/TaskList'
import { useFolderGrouping, useListOrder, useTasksList } from '../hooks/useTasks'
import type { ListOrder } from '../settings'

/**
 * Everything that can wait, soonest date first — or in your own order, in
 * folders or not. Dated tasks come back to Today on their day.
 */
export function TasksLaterView() {
  const [order, setOrder] = useListOrder('later')
  const [grouped, setGrouped] = useFolderGrouping('later')
  // The list waits for its order and its folders, so it is never shown one way and then the other.
  if (!order || grouped === undefined) return null
  return <LaterList order={order} onOrder={setOrder} grouped={grouped} onGrouped={setGrouped} />
}

function LaterList({ order, onOrder, grouped, onGrouped }: {
  order: ListOrder
  onOrder: (order: ListOrder) => void
  grouped: boolean
  onGrouped: (grouped: boolean) => void
}) {
  const manual = order === 'manual'
  const { tasks, refresh, service } = useTasksList({ view: 'later', sort: manual ? 'manual' : undefined })

  return (
    <div className="space-y-4">
      {/* The tab above already says Later: just the count, the folders and the order, no second title. */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">{tasks?.length ? `${tasks.length} waiting` : ''}</p>
        <div className="flex shrink-0 items-center gap-2">
          <GroupToggle accent="var(--color-tasks)" value={grouped} onChange={onGrouped} />
          <ListOrderSwitch value={order} onChange={onOrder} natural="Soonest first" list="Later" />
        </div>
      </div>
      <TaskList
        tasks={tasks}
        onChanged={refresh}
        reorderable={manual}
        groupedAs={grouped ? 'later' : undefined}
        emptyTitle="Nothing waiting"
        emptyDescription="Tasks that can wait go here. Give one a date and it comes back to Today on that day."
        cardActions={(task) => (
          <MoveButton
            label="Today"
            title="Do today"
            icon={Sun}
            onClick={async () => {
              await service.moveToToday(task.id)
              refresh()
            }}
          />
        )}
      />
    </div>
  )
}
