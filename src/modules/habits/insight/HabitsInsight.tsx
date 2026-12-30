import { CalendarCheck } from 'lucide-react'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { parseDateKey } from '@/core/utils/dates'
import { Heatmap, RingStat, StatTile } from '@/design/charts'
import { LoadingState, ProgressBar } from '@/design/components'
import { cn } from '@/design/cn'
import { useHabitsInsight, useHabitsService, useWeekStartsOn } from '../hooks/useHabitsService'
import type { HabitsInsight as InsightData } from '../services/habits.service'

const ACCENT = 'var(--color-habits)'
const WEEKS = 12

const dayTitle = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long' })
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** Habits done each day as a heatmap, a column a week, as many weeks as fit up to `weeks`. */
export function HabitsHeatmap({ insight, weeks = WEEKS }: { insight: InsightData; weeks?: number }) {
  const weekStartsOn = useWeekStartsOn()
  const { total } = insight
  return (
    <Heatmap
      values={insight.daily}
      label={`Habits done each day, last ${weeks} weeks`}
      accent={ACCENT}
      end={insight.today}
      weeks={weeks}
      weekStartsOn={weekStartsOn}
      max={total}
      format={(value, date) => `${dayTitle.format(parseDateKey(date))}: ${value} of ${total} done`}
    />
  )
}

/** This week's check-offs of all it could hold so far, as a ring. */
export function WeekRing({ insight, size = 64, className }: { insight: InsightData; size?: number; className?: string }) {
  const { week } = insight
  return (
    <RingStat
      value={week.done}
      max={week.possible}
      label="This week"
      hint={
        week.possible === 0
          ? 'Nothing due yet'
          : week.days === 1
            ? 'Today so far'
            : `Since ${weekdayLong.format(parseDateKey(week.start))}`
      }
      accent={ACCENT}
      size={size}
      className={className}
    />
  )
}

/**
 * Every habit's current streak beside its best — a streak stays alive
 * through yesterday until today is over, as on Trends. With `rates` (the
 * full view), each also gets a bar of how often it was done in the last
 * 30 days.
 */
export function StreakList({ insight, rates }: { insight: InsightData; rates?: Map<string, number> }) {
  return (
    <ul className="divide-y divide-line">
      {insight.habits.map(({ habit, current, best }) => {
        const rate = rates?.get(habit.id)
        return (
          <li key={habit.id} className={cn('text-sm', rates ? 'py-3' : 'py-2')}>
            <span className="flex items-baseline gap-3">
              <span
                aria-hidden
                className="size-2.5 shrink-0 self-center rounded-full"
                style={{ backgroundColor: habit.color }}
              />
              <span className="min-w-0 flex-1 truncate text-ink">{habit.name}</span>
              <span className="shrink-0 text-ink tabular-nums">
                {current > 0 ? days(current) : <span className="text-ink-faint">No streak</span>}
              </span>
              <span className="w-20 shrink-0 text-right text-xs text-ink-faint tabular-nums">best {days(best)}</span>
            </span>
            {rate !== undefined && (
              <span className="mt-2 flex items-center gap-3 pl-5.5">
                <ProgressBar
                  value={rate}
                  max={100}
                  accent={habit.color}
                  label={`${habit.name}: done on ${rate}% of the last 30 days`}
                  className="min-w-0 flex-1"
                />
                <span className="w-20 shrink-0 text-right text-xs text-ink-faint tabular-nums">{rate}% · 30 days</span>
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The dashboard's Habits panel: twelve weeks as a heatmap of habits done
 * each day, this week's rate, and every habit's current streak beside its
 * best.
 */
export function HabitsInsight() {
  const insight = useHabitsInsight(WEEKS)

  if (!insight) return <LoadingState className="py-6" />
  if (insight.total === 0) {
    return <p data-insight-empty="" className="text-sm text-ink-soft">No habits yet. Add one in Habits and its weeks fill in here.</p>
  }

  return (
    // Wide, the heatmap and the habits sit side by side; narrow, one under the other.
    <div className="@container">
      <div className="grid gap-x-8 gap-y-5 @xl:grid-cols-[auto_minmax(0,1fr)]">
        {/* The weeks, and this one's rate as a ring beside them — under them where the width runs out. */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-8 gap-y-4">
          <HabitsHeatmap insight={insight} />
          <WeekRing insight={insight} />
        </div>
        <div className="min-w-0">
          <h3 className="mb-1 text-xs font-medium text-ink-soft">Streaks</h3>
          <StreakList insight={insight} />
        </div>
      </div>
    </div>
  )
}

/** Habits' key number on the dashboard: today's ticks of the whole, with the last twelve days as its trend. */
export function HabitsStat() {
  const service = useHabitsService()
  const weekStartsOn = useWeekStartsOn()
  const insight = useWidgetValue(() => service.getInsight({ weekStartsOn, weeks: 1 }), [service, weekStartsOn])
  const left = insight ? insight.total - insight.doneToday : 0
  return (
    <StatTile
      label="Habits today"
      value={insight && insight.total > 0 ? `${insight.doneToday} of ${insight.total}` : '—'}
      hint={!insight ? undefined : insight.total === 0 ? 'No habits yet' : left === 0 ? 'All done' : `${left} to go`}
      trend={insight && insight.total > 0 ? insight.recent : undefined}
      accent={ACCENT}
      icon={CalendarCheck}
    />
  )
}
