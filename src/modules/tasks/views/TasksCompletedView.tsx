import { TaskList } from '../components/TaskList'
import { useTasksList } from '../hooks/useTasks'

export function TasksCompletedView() {
  const { tasks, refresh } = useTasksList({ view: 'completed', sort: 'updated' })
  return (
    <TaskList
      tasks={tasks}
      onChanged={refresh}
      emptyTitle="Nothing completed yet"
      emptyDescription="Finished tasks land here — check one off to see it move."
    />
  )
}
