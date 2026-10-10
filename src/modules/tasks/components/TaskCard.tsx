import { CalendarClock, Check } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { celebrate } from '@/core/settings/celebrations'
import { formatShortDate, todayKey } from '@/core/utils/dates'
import { Card, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { useTasksService } from '../hooks/useTasks'
import { isOverdue, whenOf } from '../services/tasks.service'
import { PriorityBadge } from './PriorityBadge'
import type { Task } from '../schema'

export interface TaskCardProps {
  task: Task
  onChanged: () => void
  projectTitle?: string
  /** Mark Later tasks in lists that mix both (All, a project). Today tasks carry no chip. */
  showLater?: boolean
  actions?: ReactNode
}

export function TaskCard({ task, onChanged, projectTitle, showLater = false, actions }: TaskCardProps) {
  const navigate = useNavigate()
  const base = useModuleBasePath('tasks')
  const service = useTasksService()
  const today = todayKey()
  const done = task.status === 'completed'
  const overdue = isOverdue(task, today)
  const later = showLater && whenOf(task, today) === 'later'
  const hasMeta = later || task.priority !== 3 || Boolean(task.dueDate || projectTitle) || task.tags.length > 0

  return (
    <Card
      interactive
      role="button"
      tabIndex={0}
      onClick={() => navigate(`${base}/task/${task.id}`)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) navigate(`${base}/task/${task.id}`)
      }}
      className="flex cursor-pointer items-start gap-3 p-4"
    >
      <button
        type="button"
        aria-label={done ? 'Reopen task' : 'Complete task'}
        data-tip={done ? 'Reopen — back onto Today' : 'Mark done'}
        data-tip-align="start"
        onClick={async (event) => {
          event.stopPropagation()
          // Captured before awaiting: currentTarget is only valid during dispatch.
          const checkbox = event.currentTarget
          const updated = await service.toggleComplete(task.id)
          if (updated.status === 'completed') celebrate(checkbox)
          onChanged()
        }}
        className={cn(
          'mt-0.5 flex size-5.5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150',
          done
            ? 'border-[color:var(--color-tasks)] bg-[color:var(--color-tasks)] text-white'
            : 'border-line-strong hover:border-[color:var(--color-tasks)]',
        )}
      >
        {done && <Check className="size-3.5" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className={cn('truncate text-sm font-semibold', done && 'text-ink-soft line-through decoration-1')}>
            {task.title}
          </h3>
          <div className="flex shrink-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
            {actions}
          </div>
        </div>
        {task.description.trim() && (
          <p className="mt-0.5 line-clamp-1 text-sm text-ink-soft">{task.description}</p>
        )}
        {hasMeta && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {later && <Tag>Later</Tag>}
            <PriorityBadge priority={task.priority} />
            {task.dueDate && (
              <Tag accent={overdue ? 'var(--color-quotes)' : undefined} className="gap-1">
                <CalendarClock className="size-3" />
                {overdue ? `Overdue · ${formatShortDate(task.dueDate)}` : formatShortDate(task.dueDate)}
              </Tag>
            )}
            {projectTitle && <Tag accent="var(--color-tasks)">{projectTitle}</Tag>}
            {task.tags.slice(0, 2).map((tag) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
            {task.tags.length > 2 && <Tag>+{task.tags.length - 2}</Tag>}
          </div>
        )}
      </div>
    </Card>
  )
}
