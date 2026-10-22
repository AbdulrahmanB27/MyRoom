import { ArchiveRestore, Trash2 } from 'lucide-react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { DetailToolbar, IconButton } from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { TaskList } from '../components/TaskList'
import { useTasksList } from '../hooks/useTasks'

/** Reached from Done (the Done tab stays lit here). */
export function TasksArchivedView() {
  const base = useModuleBasePath('tasks')
  const { tasks, refresh, service } = useTasksList({ view: 'archived', sort: 'updated' })
  return (
    <div className="space-y-4">
      <DetailToolbar backTo={`${base}/completed`} backLabel="Done" />
      <TaskList
        tasks={tasks}
        onChanged={refresh}
        emptyTitle="Nothing archived"
        emptyDescription="Archived tasks stay preserved here, out of your working views."
        cardActions={(task) => (
          <>
            <IconButton
              size="sm"
              label="Restore from the archive"
              tipAlign="end"
              onClick={async () => {
                await service.restoreTask(task.id)
                refresh()
              }}
            >
              <ArchiveRestore className="size-4" />
            </IconButton>
            <IconButton
              size="sm"
              tone="danger"
              label="Delete for good"
              tipAlign="end"
              onClick={async () => {
                const yes = await confirmAction({
                  title: `Delete "${task.title}" for good?`,
                  message: "This can't be undone.",
                  confirmLabel: 'Delete',
                  tone: 'danger',
                })
                if (yes) {
                  await service.deleteTask(task.id)
                  refresh()
                }
              }}
            >
              <Trash2 className="size-4" />
            </IconButton>
          </>
        )}
      />
    </div>
  )
}
