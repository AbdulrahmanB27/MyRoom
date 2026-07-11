import { ListTodo } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState } from '@/design/components'
import { useTasksService } from '../hooks/useTasks'
import { TaskCard } from './TaskCard'
import type { Task } from '../schema'

export interface TaskListProps {
  tasks: Task[] | undefined
  onChanged: () => void
  emptyTitle: string
  emptyDescription: string
  showStatus?: boolean
  cardActions?: (task: Task) => ReactNode
}

export function TaskList({ tasks, onChanged, emptyTitle, emptyDescription, showStatus, cardActions }: TaskListProps) {
  const service = useTasksService()
  const projects = useAsyncValue(() => service.listProjects(true), [service]) ?? []
  const titleById = new Map(projects.map((project) => [project.id, project.title]))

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
      {tasks.map((task) => (
        <TaskCard
          key={task.id}
          task={task}
          onChanged={onChanged}
          showStatus={showStatus}
          projectTitle={task.projectId ? titleById.get(task.projectId) : undefined}
          actions={cardActions?.(task)}
        />
      ))}
    </div>
  )
}
