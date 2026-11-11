import { CalendarDays, Hourglass } from 'lucide-react'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { parseDateKey, todayKey } from '@/core/utils/dates'
import { BarChart, StatTile } from '@/design/charts'
import { EventProgress } from '../components/EventProgress'
import { useCalendarService, useDataRevision } from '../hooks/useCalendar'
import type { CalendarInsight as InsightData } from '../services/calendar.service'
import { countdownLabel } from '../utils/countdown'
import { dayHeading, formatEventDate, formatTime } from '../utils/format'
import type { Occurrence } from '../utils/occurrences'

const accent = 'var(--color-calendar)'

/** Under-way events the panel lists before the rest would crowd it. */
const UNDER_WAY_SHOWN = 2

/** The dashboard's numbers, read through the module's own service; again whenever the hub refreshes its cards. */
function useCalendarInsight(): InsightData | undefined {
  const service = useCalendarService()
  const revision = useDataRevision()
  return useWidgetValue(() => service.getInsight(), [service, revision])
}

const events = (count: number) => (count === 1 ? '1 event' : `${count} events`)

/** "3:00 PM" for a timed occurrence, '' for an all-day one. */
const timeOf = ({ event }: Occurrence) => (!event.allDay && event.startTime ? formatTime(event.startTime) : '')

/** "Tomorrow · 3:00 PM", "Fri, Nov 13". */
const whenShort = (occurrence: Occurrence, today: string) =>
  [dayHeading(occurrence.date, today), timeOf(occurrence)].filter(Boolean).join(' · ')

/**
 * The Calendar's panel on simple mode's dashboard: how full this week
 * is and the countdown (or what's next) as two figures, each long event
 * under way with its bar, then the month ahead as bars of what starts on
 * each day, today picked out.
 */
export function CalendarInsight() {
  const insight = useCalendarInsight()
  const today = todayKey()
  if (insight === undefined) return <p className="text-sm text-ink-faint">–</p>
  if (!insight.hasEvents) {
    return (
      <p className="text-sm text-ink-soft">
        Nothing on the calendar yet — a trip, a birthday or a deadline shows here with the days left.
      </p>
    )
  }

  const { week, ahead, featured, underWay, next } = insight
  const busy = ahead.filter((day) => day.count > 0).length
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4">
        <StatTile
          label="This week"
          value={events(week.count)}
          hint={`${formatEventDate(week.from, today)} – ${formatEventDate(week.to, today)}`}
          icon={CalendarDays}
          accent={accent}
        />
        {featured ? (
          <StatTile
            label="Counting down"
            value={countdownLabel(featured)}
            hint={featured.event.title}
            icon={Hourglass}
            accent={accent}
          />
        ) : (
          <StatTile
            label="Next up"
            value={next ? dayHeading(next.date, today) : 'Nothing'}
            hint={next ? [next.event.title, timeOf(next)].filter(Boolean).join(' · ') : 'in the month ahead'}
            icon={CalendarDays}
            accent={accent}
          />
        )}
      </div>

      {underWay.length > 0 && (
        <section aria-label="Under way" className="space-y-3">
          <h3 className="text-xs font-medium text-ink-soft">Under way</h3>
          {underWay.slice(0, UNDER_WAY_SHOWN).map(({ occurrence, progress }) => (
            <div key={`${occurrence.event.id}:${occurrence.date}`}>
              <p className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-ink">
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: occurrence.event.color }}
                />
                <span className="truncate">{occurrence.event.title}</span>
              </p>
              <EventProgress occurrence={occurrence} progress={progress} className="mt-1.5" />
            </div>
          ))}
          {underWay.length > UNDER_WAY_SHOWN && (
            <p className="text-xs text-ink-faint">and {underWay.length - UNDER_WAY_SHOWN} more under way</p>
          )}
        </section>
      )}

      <section aria-label="The month ahead" className="space-y-2">
        <h3 className="flex items-baseline justify-between gap-2 text-xs font-medium text-ink-soft">
          The month ahead
          <span className="font-normal text-ink-faint">
            {busy === 0 ? 'all free' : `${busy} busy ${busy === 1 ? 'day' : 'days'}`}
          </span>
        </h3>
        {/* Today first, its label in ink; each value in its tip — one printed over the first bar would spill out of the panel. */}
        <BarChart
          data={ahead.map((day) => ({
            key: day.date,
            label: String(parseDateKey(day.date).getDate()),
            value: day.count,
            name: formatEventDate(day.date, today),
          }))}
          label="Events starting each day, today and the 30 days after"
          accent={accent}
          highlight={today}
          format={events}
          labels="none"
          height={56}
        />
      </section>
    </div>
  )
}

/**
 * The Calendar's one number for the dashboard's top row: how many events
 * this week holds, with the countdown (or what comes next) under it.
 */
export function CalendarStat() {
  const insight = useCalendarInsight()
  const today = todayKey()
  if (insight === undefined) return <StatTile label="This week" value="–" icon={CalendarDays} accent={accent} />
  const { week, featured, next } = insight
  const hint = featured
    ? `${featured.event.title} · ${countdownLabel(featured)}`
    : next
      ? `Next: ${next.event.title}, ${whenShort(next, today)}`
      : 'Nothing ahead'
  return <StatTile label="This week" value={events(week.count)} hint={hint} icon={CalendarDays} accent={accent} />
}
