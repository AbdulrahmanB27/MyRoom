import { CalendarCheck } from 'lucide-react'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { parseDateKey } from '@/core/utils/dates'
import { Heatmap, RingStat, StatTile } from '@/design/charts'
import { LoadingState } from '@/design/components'
import { useHabitsService } from '../hooks/useHabitsService'
import { habitsSettingsDefaults, type HabitsSettings } from '../settings'

const ACCENT = 'var(--color-habits)'
const WEEKS = 12

const dayTitle = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long' })
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** The week-start setting as the charts take it: 1 Monday, 0 Sunday. */
function useWeekStartsOn(): 0 | 1 {
  const prefs = useModuleSettings<HabitsSettings>('habits', habitsSettingsDefaults)
  return prefs?.weekStartsOn === 'sunday' ? 0 : 1
}

/**
 * The dashboard's Habits panel: twelve weeks as a heatmap of habits done
 * each day, this week's rate, and every habit's current streak beside its
 * best. A streak stays alive through yesterday until today is over, as on
 * Trends.
 */
export function HabitsInsight() {
  const service = useHabitsService()
  const weekStartsOn = useWeekStartsOn()
  const insight = useWidgetValue(() => service.getInsight({ weekStartsOn, weeks: WEEKS }), [service, weekStartsOn])

  if (!insight) return <LoadingState className="py-6" />
  if (insight.total === 0) {
    return <p className="text-sm text-ink-soft">No habits yet. Add one in Habits and its weeks fill in here.</p>
  }
  const { week, total } = insight

  return (
    // Wide, the heatmap and the habits sit side by side; narrow, one under the other.
    <div className="@container">
      <div className="grid gap-x-8 gap-y-5 @xl:grid-cols-[auto_minmax(0,1fr)]">
        {/* The weeks, and this one's rate as a ring beside them — under them where the width runs out. */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-8 gap-y-4">
          <Heatmap
            values={insight.daily}
            label={`Habits done each day, last ${WEEKS} weeks`}
            accent={ACCENT}
            end={insight.today}
            weeks={WEEKS}
            weekStartsOn={weekStartsOn}
            max={total}
            format={(value, date) => `${dayTitle.format(parseDateKey(date))}: ${value} of ${total} done`}
          />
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
            size={64}
          />
        </div>
        <div className="min-w-0">
          <h3 className="mb-1 text-xs font-medium text-ink-soft">Streaks</h3>
          <ul className="divide-y divide-line">
            {insight.habits.map(({ habit, current, best }) => (
              <li key={habit.id} className="flex items-baseline gap-3 py-2 text-sm">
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
              </li>
            ))}
          </ul>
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
