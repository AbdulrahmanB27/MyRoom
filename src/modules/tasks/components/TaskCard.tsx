import { CalendarClock, Check } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { celebrate } from '@/core/settings/celebrations'
import { addDays, formatShortDate, todayKey } from '@/core/utils/dates'
import { Tag, type ReorderItemProps } from '@/design/components'
import { cn } from '@/design/cn'
import { showToast } from '@/design/toasts'
import { touchTasks, useTasksService } from '../hooks/useTasks'
import { isOverdue, whenOf } from '../services/tasks.service'
import { quoted } from '../utils/quoted'
import { FolderMark, type FolderChoice } from './FolderMenu'
import { PriorityBadge } from './PriorityBadge'
import { TaskRowMenu } from './TaskRowMenu'
import type { Task } from '../schema'

export interface TaskCardProps {
  task: Task
  onChanged: () => void
  /** The folder's chip — left off where the list already says the folder (in its group, on its page). */
  folder?: FolderChoice
  /** The folders its "⋯" menu offers; without them the row has no menu (Archived has its own actions). */
  folders?: FolderChoice[]
  /**
   * A list that mixes Today and Later (All, a folder): Later tasks get a chip and a due-today date shows.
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

/**
 * The card's places on a phone, where it is a grid (from sm a flex row, and these do nothing): the title's
 * line with the grip, the circle and the actions, then a line each for the chips and the description —
 * only those it has, so an empty one adds no gap.
 */
function phoneGrid(grip: boolean, meta: boolean, description: boolean): CSSProperties {
  const lead = grip ? ['grip', 'check'] : ['check']
  const under = lead.map(() => '.')
  const rows = [[...lead, 'main', 'actions']]
  if (meta) rows.push([...under, 'meta', 'meta'])
  if (description) rows.push([...under, 'desc', 'desc'])
  return {
    gridTemplateColumns: `${lead.map(() => 'auto').join(' ')} minmax(0, 1fr) auto`,
    gridTemplateAreas: rows.map((row) => `'${row.join(' ')}'`).join(' '),
  }
}

export function TaskCard({ task, onChanged, folder, folders, showLater = false, actions, item, grip }: TaskCardProps) {
  const navigate = useNavigate()
  const base = useModuleBasePath('tasks')
  const service = useTasksService()
  const [menuOpen, setMenuOpen] = useState(false)
  const today = todayKey()
  const done = task.status === 'completed'
  const overdue = isOverdue(task, today)
  const later = showLater && whenOf(task, today) === 'later'
  const due = task.dueDate && (task.dueDate !== today || showLater) ? task.dueDate : undefined
  const hasMeta = later || task.priority !== 3 || Boolean(due || folder) || task.tags.length > 0
  const description = task.description.trim()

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
        run: () => service.setStatus(task.id, was === 'planned' ? 'planned' : 'active').then(touchTasks),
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
        'group cursor-pointer rounded-panel border border-line bg-surface px-4 py-3',
        'transition-colors duration-150 hover:border-line-strong',
        // From sm one line: the title with its chips beside it, the actions at the end. On a phone a grid,
        // so the chips get a line of their own under the title that runs on under the actions — they never
        // squeeze into the space the actions leave.
        'grid items-start gap-x-3 gap-y-1 sm:flex sm:gap-3',
      )}
      style={phoneGrid(Boolean(grip), hasMeta, Boolean(description))}
    >
      {grip && <span className="flex [grid-area:grip]">{grip}</span>}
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
          '[grid-area:check]',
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
      {/* The title with its chips beside it, then a line of the description. On a phone this box steps
          aside (contents) and the three take their own places in the card's grid. */}
      <div className="contents sm:flex sm:min-w-0 sm:flex-1 sm:flex-wrap sm:items-center sm:gap-x-2 sm:gap-y-1">
        <h3
          className={cn(
            'line-clamp-2 min-w-0 text-sm font-medium break-words [grid-area:main]',
            done && 'text-ink-soft line-through decoration-1',
          )}
        >
          {task.title}
        </h3>
        {hasMeta && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 [grid-area:meta]">
            {later && <Tag>Later</Tag>}
            <PriorityBadge priority={task.priority} />
            {due && (
              <Tag accent={overdue ? 'var(--color-danger)' : undefined} className="gap-1 whitespace-nowrap">
                <CalendarClock className="size-3" />
                {dueLabel(due, today, overdue)}
              </Tag>
            )}
            {folder && (
              // A long folder name ends in an ellipsis rather than breaking inside its chip.
              <Tag className="min-w-0 max-w-full">
                <FolderMark color={folder.color} small />
                <span className="sr-only">Folder: </span>
                <span className="truncate">{folder.name}</span>
              </Tag>
            )}
            {task.tags.slice(0, 2).map((tag) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
            {task.tags.length > 2 && <Tag>+{task.tags.length - 2}</Tag>}
          </div>
        )}
        {description && <p className="line-clamp-1 w-full text-xs text-ink-soft [grid-area:desc]">{description}</p>}
      </div>
      {(actions || folders) && (
        <div
          className={cn(
            '-my-1 flex shrink-0 items-center gap-1 transition-opacity duration-150 [grid-area:actions]',
            // Its menu is drawn outside the row: while it is up, the row's actions stay in view.
            !menuOpen &&
              'pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100',
          )}
          // The menu's clicks come up through here too (a portal bubbles to its React parent): none may open the task.
          onClick={(event) => event.stopPropagation()}
        >
          {actions}
          {folders && (
            <TaskRowMenu task={task} folders={folders} open={menuOpen} onOpenChange={setMenuOpen} onChanged={onChanged} />
          )}
        </div>
      )}
    </div>
  )
}
