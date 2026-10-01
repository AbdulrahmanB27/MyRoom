import { Archive } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { Button } from '@/design/components'
import { TaskList } from '../components/TaskList'
import { useTasksList } from '../hooks/useTasks'

/** Done, newest first. Archived tasks sit one click further down, out of the tab bar. */
export function TasksCompletedView() {
  const base = useModuleBasePath('tasks')
  const navigate = useNavigate()
  const { tasks, refresh } = useTasksList({ view: 'completed', sort: 'updated' })
  const archived = useTasksList({ view: 'archived' })
  const archivedCount = archived.tasks?.length ?? 0

  return (
    <div className="space-y-4">
      <TaskList
        tasks={tasks}
        onChanged={refresh}
        emptyTitle="Nothing done yet"
        emptyDescription="Finished tasks land here — check one off to see it move."
      />
      {archivedCount > 0 && (
        <Button size="sm" variant="ghost" onClick={() => navigate(`${base}/archived`)}>
          <Archive className="size-4" /> Archived ({archivedCount})
        </Button>
      )}
    </div>
  )
}
