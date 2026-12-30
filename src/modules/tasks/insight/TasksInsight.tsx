import { AlertCircle, Flame, ListTodo } from 'lucide-react'
import { formatDayLabel, parseDateKey } from '@/core/utils/dates'
import { LoadingState } from '@/design/components'
import { BarChart, StatTile } from '@/design/charts'
import { cn } from '@/design/cn'
import { useTasksInsight } from '../hooks/useTasks'
import { doneInTwoWeeks, isQuiet } from './numbers'
import type { TasksInsight as Insight } from '../services/tasks.service'

const ACCENT = 'var(--color-tasks)'
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' })
const days = (count: number) => (count === 1 ? '1 day' : `${count} days`)

/**
 * Tasks on simple mode's dashboard: what is open, due today and overdue,
 * the run of days with something done, and the last two weeks of done
 * tasks as bars, today's picked out.
 */
export function TasksInsight() {
  const insight = useTasksInsight()
  if (!insight) return <LoadingState />
  if (isQuiet(insight)) {
    return (
      <p data-insight-empty="" className="text-sm text-ink-soft">
        Nothing on your lists yet. Add a task and the days you get things done fill in here.
      </p>
    )
  }
  return (
    <div className="@container space-y-5">
      <TasksNumbers insight={insight} className="grid-cols-2 @md:grid-cols-4" />
      <div>
        <p className="mb-2 text-xs text-ink-soft">Done each day · {doneInTwoWeeks(insight)} in two weeks</p>
        <TasksDoneChart insight={insight} />
      </div>
    </div>
  )
}

/** The insight's four numbers — open, due today, overdue, the streak — on a grid whose columns the caller sets. */
export function TasksNumbers({ insight, className }: { insight: Insight; className?: string }) {
  return (
    <div className={cn('grid gap-x-4 gap-y-3', className)}>
      <StatTile label="Open" value={insight.open} hint="on Today and Later" />
      <StatTile label="Due today" value={insight.dueToday} hint="on Today" />
      <StatTile
        label="Overdue"
        value={insight.overdue}
        icon={insight.overdue > 0 ? AlertCircle : undefined}
        accent="var(--color-danger)"
        hint={insight.overdue > 0 ? 'first on Today' : 'nothing slipped'}
      />
      <StatTile
        label="Streak"
        value={days(insight.streak)}
        icon={insight.streak > 0 ? Flame : undefined}
        accent={ACCENT}
        hint="in a row, each with a task done"
      />
    </div>
  )
}

/** The last two weeks of done tasks as bars, today's picked out. */
export function TasksDoneChart({ insight, height }: { insight: Insight; height?: number }) {
  return (
    <BarChart
      data={insight.donePerDay.map(({ key, count }) => ({
        key,
        label: weekday.format(parseDateKey(key)),
        name: formatDayLabel(key),
        value: count,
      }))}
      label="Tasks done, last 14 days"
      accent={ACCENT}
      highlight={insight.donePerDay.at(-1)?.key}
      height={height}
    />
  )
}

/** The key number for the dashboard's top row: what is due today, and what slipped beside it. */
export function TasksStat() {
  const insight = useTasksInsight()
  return (
    <StatTile
      label="Due today"
      value={insight?.dueToday ?? '–'}
      icon={ListTodo}
      accent={ACCENT}
      hint={
        insight &&
        (insight.overdue > 0 ? (
          <span className="text-danger">+{insight.overdue} overdue</span>
        ) : insight.open > 0 ? (
          `${insight.open} open in all`
        ) : (
          'nothing open'
        ))
      }
    />
  )
}
