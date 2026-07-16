import { ChevronLeft, ChevronRight, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState, IconButton, Panel, ProgressBar, ProgressRing, SectionHeader } from '@/design/components'
import { MonthMatrix } from '../components/MonthMatrix'
import { DAY_COLOR_ACCENT } from '../schema'
import { TrendStat } from '../components/TrendStat'
import { useHabitsService } from '../hooks/useHabitsService'
import { formatHours } from '../utils/time'

const show = (value: number | undefined) => (value === undefined ? '—' : `${value}%`)

/** Rich output from lightweight input: rolling summaries + the month as a picture. */
export function HabitsTrendsView() {
  const service = useHabitsService()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())

  const trends = useAsyncValue(() => service.getTrends(), [service])
  const progress = useAsyncValue(() => service.getMonthProgress(year, month), [service, year, month])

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

  function shiftMonth(delta: number) {
    const next = new Date(year, month + delta, 1)
    setYear(next.getFullYear())
    setMonth(next.getMonth())
  }
  const monthLabel = new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const viewingCurrentMonth = year === now.getFullYear() && month === now.getMonth()
  const todayDay = viewingCurrentMonth ? now.getDate() : undefined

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

      <div className="flex items-center gap-1">
        <IconButton label="Previous month" onClick={() => shiftMonth(-1)}>
          <ChevronLeft className="size-4" />
        </IconButton>
        <span className="min-w-40 text-center text-sm font-semibold">{monthLabel}</span>
        <IconButton label="Next month" onClick={() => shiftMonth(1)}>
          <ChevronRight className="size-4" />
        </IconButton>
      </div>

      {progress === undefined ? (
        <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
      ) : (
        <>
          <Panel className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <ProgressRing pct={progress.pct} accent="var(--color-habits)" hint="of the month" />
            <div className="grid grid-cols-3 gap-x-8 gap-y-1">
              <span className="text-xs text-ink-soft">Goal</span>
              <span className="text-xs text-ink-soft">Done</span>
              <span className="text-xs text-ink-soft">Left</span>
              <span className="text-xl font-semibold tabular-nums">{progress.goal}</span>
              <span className="text-xl font-semibold tabular-nums" style={{ color: 'var(--color-habits)' }}>
                {progress.completed}
              </span>
              <span className="text-xl font-semibold tabular-nums">{progress.left}</span>
            </div>
            <div className="min-w-48 flex-1">
              <span className="mb-1.5 block text-xs text-ink-soft">
                Each day <span className="text-ink-soft/60">— colored by day quality</span>
              </span>
              <div className="flex h-14 items-end gap-px">
                {progress.dailyPct.map((pct, i) => {
                  const color = progress.dayColors[i]
                  return (
                    <span
                      key={i}
                      title={`Day ${i + 1}: ${pct}%${color ? ` · ${color} day` : ''}`}
                      className={`flex-1 rounded-t-[2px] ${i + 1 === todayDay ? 'opacity-100' : 'opacity-75'}`}
                      style={{
                        height: `${Math.max(pct, 3)}%`,
                        backgroundColor: color
                          ? DAY_COLOR_ACCENT[color]
                          : pct > 0
                            ? 'var(--color-habits)'
                            : 'var(--color-surface-2)',
                      }}
                    />
                  )
                })}
              </div>
            </div>
            <div className="min-w-36">
              <span className="mb-1.5 block text-xs text-ink-soft">Each week</span>
              <div className="flex h-14 items-end gap-1.5">
                {progress.weeks.map((week) => (
                  <span key={week.label} className="flex h-full flex-1 flex-col justify-end" title={`${week.label}: ${week.pct}%`}>
                    <span
                      className="w-6 rounded-t-[2px]"
                      style={{
                        height: `${Math.max(week.pct, 3)}%`,
                        backgroundColor: week.pct > 0 ? 'var(--color-habits)' : 'var(--color-surface-2)',
                      }}
                    />
                  </span>
                ))}
              </div>
            </div>
          </Panel>

          <Panel className="space-y-3">
            <SectionHeader title="The grid" description="Every habit, every day — filled squares are done." />
            <MonthMatrix progress={progress} todayDay={todayDay} />
          </Panel>

          <Panel className="space-y-3">
            <SectionHeader title="Per habit" description={`Completion across ${monthLabel}, strongest first`} />
            {[...progress.habits].sort((a, b) => b.pct - a.pct).map((row, rank) => (
              <div key={row.habit.id} className="flex items-center gap-3">
                <span className="w-5 text-right text-xs tabular-nums text-ink-soft/60">{rank + 1}</span>
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: row.habit.color }} />
                <span className="w-40 truncate text-sm">{row.habit.name}</span>
                <ProgressBar value={row.doneCount} max={progress.daysInMonth} accent={row.habit.color} className="flex-1" />
                <span className="w-24 text-right text-xs tabular-nums text-ink-soft">
                  {row.doneCount}/{progress.daysInMonth} · {row.pct}%
                </span>
              </div>
            ))}
          </Panel>

          {viewingCurrentMonth && progress.goal > 0 && (
            <p className="text-xs text-ink-soft/70">
              Month numbers count every day of {monthLabel}, so they naturally sit low until the month ends — the
              grid is the honest picture.
            </p>
          )}
        </>
      )}
    </div>
  )
}
