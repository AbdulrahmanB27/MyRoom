import { CalendarClock } from 'lucide-react'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { formatDayLabel, parseDateKey } from '@/core/utils/dates'
import { BarChart, SegmentedBar, StatTile } from '@/design/charts'
import { LoadingState } from '@/design/components'
import { useScheduleService } from '../hooks/useSchedule'
import type { ScheduleInsight as ScheduleInsightData } from '../services/schedule.service'
import { formatDuration } from '../utils/time'

const ACCENT = 'var(--color-schedule)'

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' })
const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const night = (minutes: number) => (minutes > 0 ? formatDuration(minutes) : 'not logged')
const signed = (minutes: number) => `${minutes > 0 ? '+' : minutes < 0 ? '−' : '±'}${formatDuration(minutes)}`

/**
 * The dashboard's Schedule panel: where this week's awake hours went, as
 * one bar split by category in each category's own colour, and the last
 * seven nights' sleep beside it. Sleep has its own chart, so it never
 * swamps the week's hours.
 */
export function ScheduleInsight() {
  const service = useScheduleService()
  const insight = useWidgetValue(() => service.getInsight(), [service])

  if (!insight) return <LoadingState className="py-6" />
  const logged = insight.nights.filter((entry) => entry.minutes !== undefined).length
  if (insight.awakeHours === 0 && logged === 0) {
    return (
      <p className="text-sm text-ink-soft">Nothing logged this week yet. Paint a few hours in Schedule and they show here.</p>
    )
  }
  return (
    // Wide, the hours and the nights side by side; narrow, one under the other.
    <div className="@container">
      <div className="grid gap-x-8 gap-y-6 @xl:grid-cols-2">
        <WeekHours insight={insight} className="min-w-0" />
        <section className="min-w-0">
          <h3 className="mb-2 flex items-baseline justify-between gap-3 text-xs font-medium text-ink-soft">
            Sleep, last 7 nights
            {insight.avgSleepMinutes !== undefined && (
              <span className="font-normal text-ink-faint tabular-nums">
                {formatDuration(insight.avgSleepMinutes)} average
              </span>
            )}
          </h3>
          <SleepNights insight={insight} height={72} />
        </section>
      </div>
    </div>
  )
}

/** Monday to today, as a short span: 'Mon–Thu' (just 'Mon' on a Monday). */
function weekSpan({ weekStart, today }: ScheduleInsightData): string {
  const day = (date: string) => weekdayShort.format(parseDateKey(date))
  return weekStart === today ? day(today) : `${day(weekStart)}–${day(today)}`
}

/**
 * Where this week's awake hours went: one bar split by category, each in
 * its own colour — the dashboard panel's, and the full view's under the week.
 */
export function WeekHours({ insight, className }: { insight: ScheduleInsightData; className?: string }) {
  return (
    <section className={className}>
      <h3 className="mb-2 flex items-baseline justify-between gap-3 text-xs font-medium text-ink-soft">
        This week, awake
        <span className="font-normal text-ink-faint tabular-nums">
          {insight.awakeHours}h · {weekSpan(insight)}
        </span>
      </h3>
      {insight.hours.length > 0 ? (
        <SegmentedBar
          segments={insight.hours.map(({ category, hours }) => ({
            key: category.id,
            label: category.name,
            value: hours,
            color: category.color,
          }))}
          label="Awake hours this week by category"
          format={(hours) => `${hours}h`}
          print="value"
        />
      ) : (
        <p className="text-sm text-ink-soft">No hours painted this week yet.</p>
      )}
    </section>
  )
}

/** The last seven nights' sleep, last night highlighted — the dashboard panel's chart, and the full view's. */
export function SleepNights({ insight, height }: { insight: ScheduleInsightData; height: number }) {
  const logged = insight.nights.filter((entry) => entry.minutes !== undefined).length
  return (
    <BarChart
      data={insight.nights.map(({ date, minutes }) => ({
        key: date,
        label: weekday.format(parseDateKey(date)),
        name: formatDayLabel(date),
        value: minutes ?? 0,
      }))}
      label="Sleep, last 7 nights"
      accent={ACCENT}
      highlight={insight.today}
      format={night}
      height={height}
      summary={
        insight.avgSleepMinutes === undefined
          ? 'No nights logged.'
          : `Average ${formatDuration(insight.avgSleepMinutes)} over ${logged} of 7 nights.`
      }
    />
  )
}

/** The average night of the last seven, against the seven before. */
export function SleepAverage({ insight }: { insight: ScheduleInsightData | undefined }) {
  const average = insight?.avgSleepMinutes
  const previous = insight?.previousAvgSleepMinutes
  const logged = insight?.nights.filter((entry) => entry.minutes !== undefined).length ?? 0
  return (
    <StatTile
      label="Sleep, 7-day average"
      value={average === undefined ? '—' : formatDuration(average)}
      hint={insight && (average === undefined ? 'No nights logged' : `${logged} of 7 nights logged`)}
      delta={
        average !== undefined && previous !== undefined
          ? { value: average - previous, period: 'vs the week before', goodWhen: 'neither', format: signed }
          : undefined
      }
      accent={ACCENT}
      icon={CalendarClock}
    />
  )
}

/** Schedule's key number on the dashboard: the average night of the last seven, against the seven before. */
export function ScheduleStat() {
  const service = useScheduleService()
  const insight = useWidgetValue(() => service.getInsight(), [service])
  return <SleepAverage insight={insight} />
}
