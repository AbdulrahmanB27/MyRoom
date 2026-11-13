import { ArrowUpRight } from 'lucide-react'
import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { addDays, formatDayLabel, parseDateKey, todayKey } from '@/core/utils/dates'
import { cn } from '@/design/cn'
import { IconButton, LoadingState, Panel, SummaryList, TitledPanel } from '@/design/components'
import { useFillHeight } from '@/design/hooks'
import { TasksDoneChart, TasksNumbers } from '../insight/TasksInsight'
import { doneInTwoWeeks } from '../insight/numbers'
import { useFolders, useTasksInsight, useTasksList } from '../hooks/useTasks'
import { isOverdue } from '../services/tasks.service'
import { TasksLaterView } from './TasksLaterView'
import { TasksTodayView } from './TasksTodayView'
import type { Task } from '../schema'

/** Below this the page scrolls as a whole rather than squeezing its lists. */
const MIN_HEIGHT = 560
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })

/**
 * Tasks full screen (the manifest's fullView): the module's own dashboard.
 * The numbers lead, over Today; the week ahead stands over Later and the
 * rail. Today is the big list, Later beside it, and the rail holds the last
 * two weeks done and the folders at a glance. Each list scrolls on its own,
 * the page fills the screen, and everything works as on its own tab — a
 * tick, a move to Later, a drag, a folder.
 */
export function TasksFullView() {
  const ref = useRef<HTMLDivElement>(null)
  const height = useFillHeight(ref, MIN_HEIGHT)
  const insight = useTasksInsight()
  // Every open task, once, for the week ahead and the folders' counts.
  const { tasks: open } = useTasksList({ view: 'all' })

  return (
    <div ref={ref} style={{ height }} className="grid grid-cols-12 grid-rows-[auto_minmax(0,1fr)] gap-5">
      {/* One band on the page's own columns: the numbers over Today, the week over Later and the rail. */}
      <Panel className="col-span-12 grid grid-cols-subgrid items-center">
        <div className="col-span-5 min-w-0">
          {insight ? <TasksNumbers insight={insight} className="grid-cols-4" /> : <LoadingState />}
        </div>
        <WeekAhead tasks={open} className="col-span-7" />
      </Panel>
      <div className="col-span-5 min-h-0">
        <TasksTodayView column />
      </div>
      <div className="col-span-4 min-h-0">
        <TasksLaterView column />
      </div>
      <div className="col-span-3 flex min-h-0 flex-col gap-5">
        <TitledPanel
          title="Done each day"
          note={insight && doneInTwoWeeks(insight) > 0 ? `${doneInTwoWeeks(insight)} in two weeks` : undefined}
        >
          {!insight ? (
            <LoadingState />
          ) : doneInTwoWeeks(insight) > 0 ? (
            <TasksDoneChart insight={insight} height={80} />
          ) : (
            <p className="text-sm text-ink-soft">Tick a task off and its day fills in here.</p>
          )}
        </TitledPanel>
        <FoldersPanel tasks={open} />
      </div>
    </div>
  )
}

/**
 * The next seven days, today first: how many tasks fall due on each — the
 * shape of the week, where the lists under it hold the tasks themselves.
 * (What slipped is the Overdue number beside it.)
 */
function WeekAhead({ tasks, className }: { tasks: Task[] | undefined; className?: string }) {
  const today = todayKey()
  const days = Array.from({ length: 7 }, (_, index) => addDays(today, index))
  const due = new Map<string, number>()
  for (const task of tasks ?? []) {
    if (task.dueDate && task.dueDate >= today) due.set(task.dueDate, (due.get(task.dueDate) ?? 0) + 1)
  }
  const total = days.reduce((sum, key) => sum + (due.get(key) ?? 0), 0)

  return (
    <section
      aria-label="This week"
      className={cn(
        // Ruled off from the numbers by a hairline in the middle of the gap between them.
        'relative min-w-0 before:absolute before:inset-y-0 before:-left-2.5 before:w-px before:bg-line',
        className,
      )}
    >
      <p className="mb-2 flex items-baseline gap-2 pl-1">
        <span className="text-sm font-semibold">This week</span>
        {tasks && <span className="text-xs text-ink-soft">{total > 0 ? `${total} due` : 'nothing dated'}</span>}
      </p>
      <ol className="grid grid-cols-7 gap-1.5">
        {days.map((key, index) => {
          const count = due.get(key) ?? 0
          const date = parseDateKey(key)
          return (
            <li
              key={key}
              className={cn(
                'flex min-w-0 flex-col items-center gap-1.5 rounded-control py-2',
                index === 0 && 'bg-[color-mix(in_oklab,var(--color-tasks)_12%,transparent)]',
              )}
            >
              <span className="sr-only">
                {formatDayLabel(key)}: {count === 0 ? 'nothing' : count} due
              </span>
              <span aria-hidden className={cn('text-xs', index === 0 ? 'font-medium text-ink' : 'text-ink-soft')}>
                {index === 0 ? 'Today' : weekday.format(date)}
              </span>
              <span aria-hidden className="text-lg leading-none font-semibold tabular-nums">
                {date.getDate()}
              </span>
              <Load count={count} />
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** A day's load as dots in the accent, four at most and then the rest as a number: quiet, and read at a glance. */
function Load({ count }: { count: number }) {
  const dots = count > 4 ? 3 : count
  return (
    <span aria-hidden className="flex h-3 items-center gap-1">
      {Array.from({ length: dots }, (_, index) => (
        <span key={index} className="size-1.5 rounded-full bg-[color:var(--color-tasks)]" />
      ))}
      {count > 4 && <span className="text-2xs leading-none font-medium text-ink-soft">+{count - 3}</span>}
      {count === 0 && <span className="h-px w-3 bg-line-strong" />}
    </span>
  )
}

/** The folders at a glance: what each holds open, what slipped in it, one click into its page. */
function FoldersPanel({ tasks }: { tasks: Task[] | undefined }) {
  const navigate = useNavigate()
  const base = useModuleBasePath('tasks')
  const folders = useFolders()
  const today = todayKey()
  return (
    <TitledPanel
      title="Folders"
      note={folders && folders.length > 0 ? folders.length : undefined}
      fill
      className="flex-1"
      actions={
        <IconButton size="sm" label="Open Folders" tipAlign="end" onClick={() => navigate(`${base}/projects`)}>
          <ArrowUpRight className="size-4" />
        </IconButton>
      }
    >
      {folders === undefined || tasks === undefined ? (
        <LoadingState />
      ) : folders.length === 0 ? (
        <p className="text-sm text-ink-soft">
          None yet. Folders keep related tasks together — work, home, a trip; make one under Folders.
        </p>
      ) : (
        <SummaryList
          items={folders.map((folder) => {
            const own = tasks.filter((task) => task.projectId === folder.id)
            const overdue = own.filter((task) => isOverdue(task, today)).length
            return {
              id: folder.id,
              name: folder.title,
              color: folder.color,
              meta: own.length === 0 ? 'empty' : `${own.length} open`,
              alert: overdue > 0 ? `${overdue} overdue` : undefined,
            }
          })}
          onOpen={(id) => navigate(`${base}/projects/${id}`)}
        />
      )}
    </TitledPanel>
  )
}
