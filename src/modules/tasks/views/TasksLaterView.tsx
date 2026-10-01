import { Sun } from 'lucide-react'
import { SectionHeader } from '@/design/components'
import { MoveButton } from '../components/MoveButton'
import { TaskList } from '../components/TaskList'
import { useTasksList } from '../hooks/useTasks'

/** Everything that can wait, soonest date first. Dated tasks come back to Today on their day. */
export function TasksLaterView() {
  const { tasks, refresh, service } = useTasksList({ view: 'later' })

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Later"
        description={tasks === undefined || tasks.length === 0 ? undefined : `${tasks.length} waiting`}
      />
      <TaskList
        tasks={tasks}
        onChanged={refresh}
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
