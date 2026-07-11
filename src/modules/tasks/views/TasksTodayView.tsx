import { formatDayLabel, todayKey } from '@/core/utils/dates'
import { SectionHeader } from '@/design/components'
import { TaskList } from '../components/TaskList'
import { useTasksList } from '../hooks/useTasks'

/** Focus, not everything: active, urgent, and due tasks. */
export function TasksTodayView() {
  const { tasks, refresh } = useTasksList({ view: 'today', sort: 'priority' })
  return (
    <div className="space-y-4">
      <SectionHeader
        title={formatDayLabel(todayKey())}
        description="What's active, urgent, or due — nothing else."
      />
      <TaskList
        tasks={tasks}
        onChanged={refresh}
        showStatus
        emptyTitle="A clear day"
        emptyDescription="Nothing active, urgent, or due today. Pull something from the inbox when you're ready."
      />
    </div>
  )
}
