import { ArchiveRestore, Trash2 } from 'lucide-react'
import { TaskList } from '../components/TaskList'
import { useTasksList } from '../hooks/useTasks'

export function TasksArchivedView() {
  const { tasks, refresh, service } = useTasksList({ view: 'archived', sort: 'updated' })
  return (
    <TaskList
      tasks={tasks}
      onChanged={refresh}
      emptyTitle="Nothing archived"
      emptyDescription="Archived tasks stay preserved here, out of your working views."
      cardActions={(task) => (
        <>
          <button
            type="button"
            title="Restore"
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
            title="Delete permanently"
            aria-label="Delete task permanently"
            onClick={async () => {
              if (window.confirm(`Delete "${task.title}" permanently? This cannot be undone.`)) {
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
  )
}
