import { ArchiveRestore, ArrowLeft, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { TaskList } from '../components/TaskList'
import { useTasksList } from '../hooks/useTasks'
import { confirmAction } from '@/design/dialogs'

/** Reached from Done (the Done tab stays lit here). */
export function TasksArchivedView() {
  const base = useModuleBasePath('tasks')
  const { tasks, refresh, service } = useTasksList({ view: 'archived', sort: 'updated' })
  return (
    <div className="space-y-4">
      <Link
        to={`${base}/completed`}
        className="flex w-fit items-center gap-1.5 text-sm text-ink-soft transition-colors duration-150 hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Done
      </Link>
      <TaskList
        tasks={tasks}
        onChanged={refresh}
        emptyTitle="Nothing archived"
        emptyDescription="Archived tasks stay preserved here, out of your working views."
        cardActions={(task) => (
          <>
            <button
              type="button"
              data-tip="Restore from the archive" data-tip-align="end"
              aria-label="Restore task"
              onClick={async () => {
                await service.restoreTask(task.id)
                refresh()
              }}
              className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
            >
              <ArchiveRestore className="size-4" />
            </button>
            <button
              type="button"
              data-tip="Delete permanently — can't be undone" data-tip-align="end"
              aria-label="Delete task permanently"
              onClick={async () => {
                const yes = await confirmAction({
                  title: `Delete "${task.title}" for good?`,
                  message: "This can't be undone.",
                  confirmLabel: 'Delete',
                })
                if (yes) {
                  await service.deleteTask(task.id)
                  refresh()
                }
              }}
              className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-[color:var(--color-quotes)]"
            >
              <Trash2 className="size-4" />
            </button>
          </>
        )}
      />
    </div>
  )
}
