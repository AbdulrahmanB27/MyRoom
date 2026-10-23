import { Sun } from 'lucide-react'
import { ListOrderSwitch } from '../components/ListOrderSwitch'
import { MoveButton } from '../components/MoveButton'
import { TaskList } from '../components/TaskList'
import { useListOrder, useTasksList } from '../hooks/useTasks'
import type { ListOrder } from '../settings'

/**
 * Everything that can wait, soonest date first — or in your own order.
 * Dated tasks come back to Today on their day.
 */
export function TasksLaterView() {
  const [order, setOrder] = useListOrder('later')
  // The list waits for its order, so it is never shown sorted one way and then the other.
  return order ? <LaterList order={order} onOrder={setOrder} /> : null
}

function LaterList({ order, onOrder }: { order: ListOrder; onOrder: (order: ListOrder) => void }) {
  const manual = order === 'manual'
  const { tasks, refresh, service } = useTasksList({ view: 'later', sort: manual ? 'manual' : undefined })

  return (
    <div className="space-y-4">
      {/* The tab above already says Later: just the count and the order, no second title. */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">{tasks?.length ? `${tasks.length} waiting` : ''}</p>
        <ListOrderSwitch value={order} onChange={onOrder} natural="Soonest first" list="Later" />
      </div>
      <TaskList
        tasks={tasks}
        onChanged={refresh}
        reorderable={manual}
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
