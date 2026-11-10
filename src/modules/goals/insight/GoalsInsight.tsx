import { Target } from 'lucide-react'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { formatDayLabel, parseDateKey } from '@/core/utils/dates'
import { BarChart, StatTile } from '@/design/charts'
import { LoadingState, ProgressBar } from '@/design/components'
import { useGoalsService } from '../hooks/useGoals'

const ACCENT = 'var(--color-goals)'
/** Goals listed before the rest are only counted. */
const SHOWN = 4
const WEEKS = 8

const steps = (n: number) => `${n} ${n === 1 ? 'step' : 'steps'}`
const monthDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

/** A week's label under its bar: its Monday — with the month where one begins ('Oct 5', '12', '19'). */
function weekLabel(start: string, previous: string | undefined): string {
  const date = parseDateKey(start)
  return previous?.slice(0, 7) === start.slice(0, 7) ? String(date.getDate()) : monthDay.format(date)
}

/**
 * The dashboard's Goals panel: each active goal's progress, in your order,
 * and the steps finished each of the last eight weeks — how the wall has
 * been moving lately.
 */
export function GoalsInsight() {
  const service = useGoalsService()
  const insight = useWidgetValue(() => service.getInsight({ weeks: WEEKS }), [service])

  if (!insight) return <LoadingState className="py-6" />
  const moved = insight.weekly.some((week) => week.count > 0)
  if (insight.goals.length === 0 && !moved) {
    return (
      <p className="text-sm text-ink-soft">No goals on the wall yet. Name one in Goals and its progress shows here.</p>
    )
  }
  const shown = insight.goals.slice(0, SHOWN)
  const more = insight.goals.length - shown.length
  const thisWeek = insight.weekly.at(-1)?.start

  return (
    <div className="space-y-5">
      {shown.length > 0 ? (
        <ul className="space-y-3">
          {shown.map(({ goal, percent, stepCount }) => (
            <li key={goal.id}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-ink">{goal.title}</span>
                <span className="shrink-0 text-xs text-ink-soft tabular-nums">
                  {stepCount > 0 ? `${percent}%` : 'No steps yet'}
                </span>
              </div>
              <ProgressBar value={percent} max={100} accent={ACCENT} label={goal.title} className="mt-1.5" />
            </li>
          ))}
          {more > 0 && <li className="text-xs text-ink-faint">and {more} more</li>}
        </ul>
      ) : (
        <p className="text-sm text-ink-soft">No active goals right now.</p>
      )}
      <div>
        <h3 className="mb-2 text-xs font-medium text-ink-soft">Steps done each week</h3>
        <BarChart
          data={insight.weekly.map(({ start, count }, index) => ({
            key: start,
            label: weekLabel(start, insight.weekly[index - 1]?.start),
            name: `Week of ${formatDayLabel(start)}`,
            value: count,
          }))}
          label={`Steps done each week, last ${WEEKS} weeks`}
          accent={ACCENT}
          highlight={thisWeek}
          format={steps}
          height={72}
          summary={`${steps(insight.weekly.reduce((sum, week) => sum + week.count, 0))} in ${WEEKS} weeks.`}
        />
      </div>
    </div>
  )
}

/** Goals' key number on the dashboard: steps finished this month, last month beside it, the weeks as its trend. */
export function GoalsStat() {
  const service = useGoalsService()
  const insight = useWidgetValue(() => service.getInsight({ weeks: 12 }), [service])
  return (
    <StatTile
      label="Steps this month"
      value={insight ? insight.stepsThisMonth : '—'}
      hint={insight && `${steps(insight.stepsLastMonth)} last month`}
      trend={insight?.weekly.map((week) => week.count)}
      accent={ACCENT}
      icon={Target}
    />
  )
}
