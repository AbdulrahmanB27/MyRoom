import { CalendarClock, Check } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { celebrate } from '@/core/settings/celebrations'
import { addDays, formatShortDate, todayKey } from '@/core/utils/dates'
import { Tag, type ReorderItemProps } from '@/design/components'
import { cn } from '@/design/cn'
import { showToast } from '@/design/toasts'
import { touchTasks, useTasksService } from '../hooks/useTasks'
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
  /** At the right of the card. With a mouse they show while the card is pointed at or focused; on touch, always. */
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

/** A title as a toast quotes it: short enough to keep the pill on one line. */
function quoted(title: string): string {
  return `“${title.length > 36 ? `${title.slice(0, 35).trimEnd()}…` : title}”`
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

  async function toggle(checkbox: HTMLElement) {
    const was = task.status
    const finished = (await service.toggleComplete(task.id)).status === 'completed'
    if (finished) celebrate(checkbox)
    onChanged()
    if (!finished) return
    // A finished task leaves its list at once; the toast is the way back from a mis-tap —
    // to the list it was on (Later stays Later), not just onto Today.
    showToast({
      message: `${quoted(task.title)} done`,
      action: {
        label: 'Undo',
        run: () =>
          void service.setStatus(task.id, was === 'planned' ? 'planned' : 'active').then(touchTasks),
      },
    })
  }

  return (
    // The list row every module shares: flat on the page (shadows are for widgets and dialogs), its edge
    // darkening under the pointer — colour only, nothing that moves the list.
    <div
      {...item}
      role="button"
      tabIndex={0}
      onClick={() => navigate(`${base}/task/${task.id}`)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) navigate(`${base}/task/${task.id}`)
      }}
      className={cn(
        'group flex cursor-pointer items-start gap-3 rounded-panel border border-line bg-surface px-4 py-3',
        'transition-colors duration-150 hover:border-line-strong',
      )}
    >
      {grip}
      <button
        type="button"
        aria-label={done ? 'Reopen task' : 'Complete task'}
        data-tip={done ? 'Reopen — back onto Today' : 'Mark done'}
        data-tip-align="start"
        onClick={(event) => {
          event.stopPropagation()
          // Captured before awaiting: currentTarget is only valid during dispatch.
          void toggle(event.currentTarget)
        }}
        className={cn(
          'relative flex size-5.5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150',
          // The circle stays small, its hit area doesn't: 32px, and 44 on touch, where a near miss
          // would open the task instead. ::before, since the tip owns ::after.
          "before:absolute before:-inset-[5px] before:rounded-full before:content-[''] pointer-coarse:before:-inset-[11px]",
          done
            ? 'border-[color:var(--color-tasks)] bg-[color:var(--color-tasks)] text-white'
            : 'border-line-strong hover:border-[color:var(--color-tasks)]',
        )}
      >
        {done && <Check className="size-3.5" />}
      </button>
      {/* The title with its chips beside it (under it on a phone), then a line of the description. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <h3
          className={cn(
            'line-clamp-2 min-w-0 text-sm font-medium break-words',
            done && 'text-ink-soft line-through decoration-1',
          )}
        >
          {task.title}
        </h3>
        {hasMeta && (
          <div className="flex flex-wrap items-center gap-1.5 max-sm:order-last max-sm:w-full">
            {later && <Tag>Later</Tag>}
            <PriorityBadge priority={task.priority} />
            {due && (
              <Tag accent={overdue ? 'var(--color-danger)' : undefined} className="gap-1">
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
        {task.description.trim() && <p className="line-clamp-1 w-full text-xs text-ink-soft">{task.description}</p>}
      </div>
      {actions && (
        <div
          className={cn(
            '-my-1 flex shrink-0 items-center gap-1 transition-opacity duration-150',
            'pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100',
          )}
          onClick={(event) => event.stopPropagation()}
        >
          {actions}
        </div>
      )}
    </div>
  )
}
