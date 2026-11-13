import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { addDays, formatDayLabel, formatShortDate, todayKey } from '@/core/utils/dates'
import { Button, IconButton, LoadingState, Panel } from '@/design/components'
import { CategoryPalette } from '../components/CategoryPalette'
import { FillGapButtons } from '../components/FillGapButtons'
import { HourPaintColumn } from '../components/HourPaintColumn'
import { SleepPanel } from '../components/SleepPanel'
import { WeekGrid } from '../components/WeekGrid'
import { useScheduleRevision, useScheduleService } from '../hooks/useSchedule'
import { useScheduleDay } from '../hooks/useScheduleDay'
import { SleepAverage, SleepNights, WeekHours } from '../insight/ScheduleInsight'
import { awakeHoursOf, type BalanceSummary } from '../services/schedule.service'
import { weekStart } from '../utils/time'

/** A panel's own header: its title and a line under it, and its controls at the right. */
function PanelHeader({ title, description, actions }: { title: string; description: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="mt-0.5 text-xs text-ink-soft">{description}</p>
      </div>
      {actions && <div className="-my-1 -mr-2 flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  )
}

/**
 * Schedule full screen (manifest `fullView`): one day to paint — today
 * unless another is picked — as tall as the room allows, with its brush
 * and fill helpers; the week it falls in beside it, where a day's header
 * shows that day in the column, and that week's awake hours by category
 * under it; and sleep — the 7-night average, the shown day's night to
 * log, the last seven as a chart — and the last seven days against the
 * ideal. One date drives it all: the week follows the day.
 */
export function ScheduleFullView() {
  const service = useScheduleService()
  const revision = useScheduleRevision()
  const today = todayKey()
  const [date, setDate] = useState(today)
  const shown = useScheduleDay(date)
  const { categories, day, dayType, brush, setBrush } = shown
  // Everything here re-reads after a write in the day column (`shown.version`) or anywhere else (`revision`).
  const writes = [shown.version, revision]
  const keep = { keepPrevious: true }
  const start = weekStart(date)
  const week = useAsyncValue(() => service.getWeek(start), [service, start, ...writes], keep)
  const insight = useAsyncValue(() => service.getInsight(), [service, today, ...writes], keep)
  const balance = useAsyncValue(() => service.getBalance(7), [service, today, ...writes], keep)
  const thisWeek = weekStart(today)

  if (!categories || !day || !week || !insight) return <LoadingState />

  const isToday = date === today
  const go = (target: string) => setDate(target > today ? today : target)
  const logged = day.slots.filter((slot) => slot !== null).length
  const weekLogged = week.reduce((sum, entry) => sum + entry.slots.filter((slot) => slot !== null).length, 0)
  const upToToday = week.filter((entry) => entry.date <= today)

  return (
    // Wider screens give the day and the rail more room, not just the week.
    <div className="@container lg:h-[calc(100dvh-11rem)] lg:min-h-[38rem]">
      <div className="grid h-full gap-6 lg:grid-cols-[22rem_minmax(0,1fr)_22rem] @[100rem]:grid-cols-[26rem_minmax(0,1fr)_26rem]">
        <Panel role="region" aria-label="Day" className="flex min-h-0 flex-col gap-4">
          <PanelHeader
            title={isToday ? 'Today' : formatDayLabel(date)}
            description={`${isToday ? formatDayLabel(date) : dayType === 'weekend' ? 'Weekend' : 'Weekday'} · ${logged}h logged`}
            actions={
              <>
                <IconButton label="Previous day" onClick={() => go(addDays(date, -1))}>
                  <ChevronLeft className="size-4" />
                </IconButton>
                {!isToday && (
                  <Button size="sm" variant="ghost" onClick={() => go(today)}>
                    Today
                  </Button>
                )}
                <IconButton label="Next day" tipAlign="end" onClick={() => go(addDays(date, 1))} disabled={isToday}>
                  <ChevronRight className="size-4" />
                </IconButton>
              </>
            }
          />
          <CategoryPalette
            categories={categories.filter((category) => !category.archived)}
            brush={brush}
            onBrushChange={setBrush}
          />
          {/* The hours share what height the room gives: taller screens, taller hours. */}
          <div className="min-h-[24rem] flex-1">
            <HourPaintColumn
              slots={day.slots}
              categories={categories}
              brush={brush}
              onPaint={(hours) => void shown.paint(hours)}
              label={`Hours of ${isToday ? 'today' : formatDayLabel(date)}`}
              showLabels
              showNames
              nowHour={isToday ? new Date().getHours() : undefined}
              size="fill"
            />
          </div>
          <FillGapButtons
            isToday={isToday}
            onCopy={() => void shown.copyPrevious()}
            onIdeal={() => void shown.applyIdeal()}
          />
        </Panel>

        <Panel role="region" aria-label="Week" className="flex min-h-0 min-w-0 flex-col gap-3">
          <PanelHeader
            title={`Week of ${formatShortDate(start)}`}
            description={`${weekLogged}h logged · pick a day to paint it`}
            actions={
              <>
                <IconButton label="Previous week" onClick={() => go(addDays(date, -7))}>
                  <ChevronLeft className="size-4" />
                </IconButton>
                {start !== thisWeek && (
                  <Button size="sm" variant="ghost" onClick={() => go(today)}>
                    This week
                  </Button>
                )}
                <IconButton
                  label="Next week"
                  tipAlign="end"
                  onClick={() => go(addDays(date, 7))}
                  disabled={start >= thisWeek}
                >
                  <ChevronRight className="size-4" />
                </IconButton>
              </>
            }
          />
          <div className="min-h-[22rem] flex-1">
            <WeekGrid days={week} categories={categories} today={today} selected={date} onPick={go} fill />
          </div>
          {/* That week's awake hours by category, as far as it has gone: the dashboard's own bar. */}
          <WeekHours
            {...awakeHoursOf(categories, upToToday.map((entry) => entry.slots))}
            from={start}
            to={upToToday.at(-1)?.date ?? start}
            title={start === thisWeek ? 'This week, awake' : 'That week, awake'}
            className="border-t border-line pt-4"
          />
        </Panel>

        <aside aria-label="Sleep and balance" className="-m-1 flex min-h-0 min-w-0 flex-col gap-4 overflow-y-auto p-1">
          <Panel className="space-y-4">
            <h3 className="text-base font-semibold">Sleep</h3>
            <SleepAverage insight={insight} />
            <section aria-label="Sleep to log" className="space-y-2">
              <span className="block text-xs font-medium text-ink-soft">
                {isToday ? 'Last night' : `The night before ${formatDayLabel(date)}`}
              </span>
              <SleepPanel
                sleepStart={day.sleepStart}
                sleepEnd={day.sleepEnd}
                sleepQuality={day.sleepQuality}
                onSave={(sleep) => void shown.saveSleep(sleep)}
              />
            </section>
            <div>
              <span className="mb-2 block text-xs font-medium text-ink-soft">Last 7 nights</span>
              <SleepNights insight={insight} height={96} />
            </div>
          </Panel>
          {balance && <IdealGap balance={balance} />}
        </aside>
      </div>
    </div>
  )
}

/**
 * The last seven days against the ideal, one line a category: the hours
 * spent as a bar in the category's colour, the ideal as a tick across it,
 * and both in figures — Balance's comparison, small enough to sit beside.
 */
function IdealGap({ balance }: { balance: BalanceSummary }) {
  const rows = balance.rows.filter((row) => row.actualHours > 0 || row.idealHours > 0)
  const hasIdeal = rows.some((row) => row.idealHours > 0)
  const max = Math.max(1, ...rows.map((row) => Math.max(row.actualHours, row.idealHours)))
  return (
    <Panel className="space-y-4">
      <PanelHeader title="Against your ideal" description={`Last 7 days · ${balance.coveragePct}% of hours logged`} />
      {rows.length === 0 ? (
        <p className="text-sm text-ink-soft">Nothing painted in the last 7 days yet.</p>
      ) : (
        <>
          <ul className="space-y-2.5">
            {rows.map(({ category, actualHours, idealHours }) => (
              <li key={category.id} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 text-ink">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
                  <span className="truncate">{category.name}</span>
                </span>
                <span aria-hidden className="relative h-2 rounded-full bg-surface-2">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ width: `${(actualHours / max) * 100}%`, backgroundColor: category.color }}
                  />
                  {idealHours > 0 && (
                    <span
                      className="absolute -inset-y-1 w-0.5 rounded-full bg-ink"
                      style={{ left: `calc(${(idealHours / max) * 100}% - 1px)` }}
                    />
                  )}
                </span>
                <span className="text-right text-ink-soft tabular-nums">
                  {actualHours}h{idealHours > 0 && <span className="text-ink-faint"> / {idealHours}h</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-faint">
            {hasIdeal ? 'Bar: the hours spent. Tick: your ideal.' : 'Paint an ideal day in Ideal to see the gap.'}
          </p>
        </>
      )}
    </Panel>
  )
}
