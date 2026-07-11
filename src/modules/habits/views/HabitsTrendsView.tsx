import { TrendingUp } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState, Panel, SectionHeader } from '@/design/components'
import { TrendStat } from '../components/TrendStat'
import { useHabitsService } from '../hooks/useHabitsService'
import { formatHours } from '../utils/time'

const show = (value: number | undefined) => (value === undefined ? '—' : `${value}%`)

/** Rich output from lightweight input: the last 30 days, summarized. */
export function HabitsTrendsView() {
  const service = useHabitsService()
  const trends = useAsyncValue(() => service.getTrends(), [service])

  if (trends === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (trends.perHabit30.length === 0) {
    return (
      <EmptyState
        icon={TrendingUp}
        accent="var(--color-habits)"
        title="No trends yet"
        description="Add habits and log a few days — summaries appear as your history grows."
      />
    )
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <TrendStat label="Today" value={show(trends.todayPct)} />
        <TrendStat label="Last 7 days" value={show(trends.last7Pct)} />
        <TrendStat label="Last 30 days" value={show(trends.last30Pct)} />
        <TrendStat
          label="Perfect streak"
          value={`${trends.perfectStreak}`}
          hint={trends.perfectStreak === 1 ? 'day, all habits done' : 'days, all habits done'}
        />
        <TrendStat label="Green days" value={`${trends.greenDays30}`} hint="last 30 days" />
        <TrendStat label="Red days" value={`${trends.redDays30}`} hint="last 30 days" />
        <TrendStat
          label="Avg sleep"
          value={trends.avgSleepMinutes === undefined ? '—' : formatHours(trends.avgSleepMinutes)}
          hint={trends.avgSleepMinutes === undefined ? 'log sleep to see this' : 'last 30 days'}
        />
      </div>
      <Panel className="space-y-3">
        <SectionHeader title="Per habit" description="Completion over the last 30 days" />
        {trends.perHabit30.map(({ habit, pct }) => (
          <div key={habit.id} className="flex items-center gap-3">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: habit.color }} />
            <span className="w-40 truncate text-sm">{habit.name}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
              <span className="block h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: habit.color }} />
            </span>
            <span className="w-10 text-right text-xs font-medium tabular-nums text-ink-soft">{pct}%</span>
          </div>
        ))}
      </Panel>
    </div>
  )
}
