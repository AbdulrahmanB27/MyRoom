import { ListTodo } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState, ReorderGrip } from '@/design/components'
import { useDragReorder } from '@/design/useDragReorder'
import { useTasksService } from '../hooks/useTasks'
import { TaskCard } from './TaskCard'
import type { Task } from '../schema'

export interface TaskListProps {
  tasks: Task[] | undefined
  onChanged: () => void
  emptyTitle: string
  emptyDescription: string
  showLater?: boolean
  cardActions?: (task: Task) => ReactNode
  /** The list is in "My order": cards get grips and a drop reorders (reorderTasks). Never on a sorted list. */
  reorderable?: boolean
}

export function TaskList({
  tasks,
  onChanged,
  emptyTitle,
  emptyDescription,
  showLater,
  cardActions,
  reorderable = false,
}: TaskListProps) {
  const service = useTasksService()
  const projects = useAsyncValue(() => service.listProjects(true), [service]) ?? []
  const titleById = new Map(projects.map((project) => [project.id, project.title]))
  const byId = new Map((tasks ?? []).map((task) => [task.id, task]))
  const { order, itemProps, handleProps } = useDragReorder({
    ids: (tasks ?? []).map((task) => task.id),
    disabled: !reorderable,
    onReorder: async (ids) => {
      await service.reorderTasks(ids)
      onChanged()
    },
  })

  if (tasks === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (tasks.length === 0) {
    return (
      <EmptyState icon={ListTodo} accent="var(--color-tasks)" title={emptyTitle} description={emptyDescription} />
    )
  }
  return (
    <div className="space-y-3">
      {order.map((id) => {
        const task = byId.get(id)
        if (!task) return null
        return (
          <TaskCard
            key={id}
            task={task}
            onChanged={onChanged}
            showLater={showLater}
            projectTitle={task.projectId ? titleById.get(task.projectId) : undefined}
            actions={cardActions?.(task)}
            item={reorderable ? itemProps(id) : undefined}
            grip={
              reorderable && (
                <ReorderGrip name={task.title} className="-mx-1.5 mt-0.5 h-5.5 w-5" {...handleProps(id)} />
              )
            }
          />
        )
      })}
    </div>
  )
}
