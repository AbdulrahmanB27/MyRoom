import { CalendarClock, Check } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { celebrate } from '@/core/settings/celebrations'
import { addDays, formatShortDate, todayKey } from '@/core/utils/dates'
import { Card, Tag, type ReorderItemProps } from '@/design/components'
import { cn } from '@/design/cn'
import { useTasksService } from '../hooks/useTasks'
import { isOverdue, whenOf } from '../services/tasks.service'
import { PriorityBadge } from './PriorityBadge'
import type { Task } from '../schema'

export interface TaskCardProps {
  task: Task
  onChanged: () => void
  projectTitle?: string
  /**
   * A list that mixes Today and Later (All, a project): Later tasks get a chip and a due-today date shows.
   * Elsewhere both are left off — Today tasks carry no chip, and on Today every task added there is due today.
   */
  showLater?: boolean
  actions?: ReactNode
  /** In a list in "My order": the card's part (useDragReorder's itemProps) and its grip, at the left. */
  item?: ReorderItemProps
  grip?: ReactNode
}

/** A date as a card shows it: the days either side of today by name, so one left undone reads "Overdue · Yesterday". */
function dueLabel(dueDate: string, today: string, overdue: boolean): string {
  const near = { [addDays(today, -1)]: 'Yesterday', [today]: 'Today', [addDays(today, 1)]: 'Tomorrow' }
  const day = near[dueDate] ?? formatShortDate(dueDate)
  return overdue ? `Overdue · ${day}` : day
}

export function TaskCard({ task, onChanged, projectTitle, showLater = false, actions, item, grip }: TaskCardProps) {
  const navigate = useNavigate()
  const base = useModuleBasePath('tasks')
  const service = useTasksService()
  const today = todayKey()
  const done = task.status === 'completed'
  const overdue = isOverdue(task, today)
  const later = showLater && whenOf(task, today) === 'later'
  const due = task.dueDate && (task.dueDate !== today || showLater) ? task.dueDate : undefined
  const hasMeta = later || task.priority !== 3 || Boolean(due || projectTitle) || task.tags.length > 0

  return (
    <Card
      {...item}
      interactive
      role="button"
      tabIndex={0}
      onClick={() => navigate(`${base}/task/${task.id}`)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) navigate(`${base}/task/${task.id}`)
      }}
      className="flex cursor-pointer items-start gap-3 p-4"
    >
      {grip}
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
            {due && (
              <Tag accent={overdue ? 'var(--color-quotes)' : undefined} className="gap-1">
                <CalendarClock className="size-3" />
                {dueLabel(due, today, overdue)}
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
