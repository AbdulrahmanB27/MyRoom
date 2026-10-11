import { CalendarDays } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { addDays, daysBetween, todayKey } from '@/core/utils/dates'
import { Button, EmptyState } from '@/design/components'
import { EventRow } from '../components/EventRow'
import { useCalendarService } from '../hooks/useCalendar'
import { dayHeading, formatEventDate } from '../utils/format'
import { agendaDays } from '../utils/occurrences'
import { useCalendarOutletContext } from './CalendarLayout'

/** How far the agenda looks at first, and how much further each "show more" goes. */
const WEEKS_STEP = 8

/**
 * The agenda: what is coming, day by day — Today, Tomorrow, then dates.
 * A trip under way is listed under Today; each occurrence shows once.
 */
export function CalendarUpcomingView() {
  const base = useModuleBasePath('calendar')
  const navigate = useNavigate()
  const service = useCalendarService()
  const { addedAt } = useCalendarOutletContext()
  const [weeks, setWeeks] = useState(WEEKS_STEP)

  const today = todayKey()
  const until = addDays(today, weeks * 7 - 1)
  const occurrences = useAsyncValue(() => service.occurrences(today, until), [service, today, until, addedAt], {
    keepPrevious: true,
  })
  const days = useMemo(() => agendaDays(occurrences ?? [], today), [occurrences, today])
  const back = `${base}/upcoming`
  const further = (
    <Button size="sm" variant="ghost" onClick={() => setWeeks((current) => current + WEEKS_STEP)}>
      Look {WEEKS_STEP} weeks further
    </Button>
  )

  if (occurrences === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (days.length === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        accent="var(--color-calendar)"
        title={`Nothing in the next ${weeks} weeks`}
        description="Type an event in above — a date and time in the line are read out of it — or look further ahead."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="sm" variant="primary" onClick={() => navigate(`${base}/new`, { state: { back } })}>
              New event
            </Button>
            {further}
          </div>
        }
      />
    )
  }

  return (
    <div className="space-y-5">
      {days.map((day) => {
        const near = daysBetween(today, day.date) <= 1
        return (
          <section key={day.date} aria-label={dayHeading(day.date, today)}>
            <h2 className="mb-1 flex items-baseline gap-2 text-sm font-semibold">
              {dayHeading(day.date, today)}
              {near && <span className="text-xs font-normal text-ink-soft">{formatEventDate(day.date, today)}</span>}
            </h2>
            <div className="-mx-2">
              {day.occurrences.map((occurrence) => (
                <EventRow
                  key={`${occurrence.event.id}:${occurrence.date}`}
                  occurrence={occurrence}
                  today={today}
                  base={base}
                  back={back}
                />
              ))}
            </div>
          </section>
        )
      })}
      <div className="flex justify-center">{further}</div>
    </div>
  )
}
