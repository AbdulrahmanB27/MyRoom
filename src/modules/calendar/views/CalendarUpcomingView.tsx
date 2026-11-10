import { CalendarDays } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { addDays, daysBetween, todayKey } from '@/core/utils/dates'
import { Button, EmptyState, LoadingState } from '@/design/components'
import { DeleteEvent } from '../components/DeleteEvent'
import { EventRow } from '../components/EventRow'
import { useCalendarService, useDataRevision } from '../hooks/useCalendar'
import { dayHeading, formatEventDate } from '../utils/format'
import { agendaDays, type Occurrence } from '../utils/occurrences'
import { progressOf, type Progress } from '../utils/progress'
import { useCalendarOutletContext } from './CalendarLayout'

/** How far the agenda looks at first, and how much further each "show more" goes. */
const WEEKS_STEP = 8

/**
 * The agenda: what is coming, day by day — Today, Tomorrow, then dates.
 * Long events under way come first, each with its bar ('Day 12 of 40 ·
 * 28 days left'); each occurrence shows once.
 */
export function CalendarUpcomingView() {
  const base = useModuleBasePath('calendar')
  const navigate = useNavigate()
  const service = useCalendarService()
  const { addedAt } = useCalendarOutletContext()
  const [weeks, setWeeks] = useState(WEEKS_STEP)
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const revision = useDataRevision()

  const today = todayKey()
  const until = addDays(today, weeks * 7 - 1)
  const occurrences = useAsyncValue(
    () => service.occurrences(today, until),
    [service, today, until, addedAt, version, revision],
    { keepPrevious: true },
  )
  const { underWay, days } = useMemo(() => {
    const now = new Date()
    const running: { occurrence: Occurrence; progress: Progress }[] = []
    const rest: Occurrence[] = []
    for (const occurrence of occurrences ?? []) {
      const progress = progressOf(occurrence, now)
      if (progress) running.push({ occurrence, progress })
      else rest.push(occurrence)
    }
    running.sort((a, b) => a.progress.daysLeft - b.progress.daysLeft || b.progress.days - a.progress.days)
    return { underWay: running, days: agendaDays(rest, today) }
  }, [occurrences, today])
  const back = `${base}/upcoming`
  const further = (
    <Button size="sm" variant="ghost" onClick={() => setWeeks((current) => current + WEEKS_STEP)}>
      Look {WEEKS_STEP} weeks further
    </Button>
  )
  const row = (occurrence: Occurrence, progress?: Progress) => (
    <EventRow
      key={`${occurrence.event.id}:${occurrence.date}`}
      occurrence={occurrence}
      today={today}
      base={base}
      back={back}
      progress={progress}
      actions={
        <DeleteEvent event={occurrence.event} date={occurrence.date} look="row" onDeleted={refresh} onUndone={refresh} />
      }
    />
  )

  if (occurrences === undefined) return <LoadingState />
  if (days.length === 0 && underWay.length === 0) {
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
    <div className="space-y-6">
      {underWay.length > 0 && (
        <section aria-label="Under way" className="space-y-2">
          <h2 className="text-sm font-semibold">Under way</h2>
          <div className="space-y-2">{underWay.map(({ occurrence, progress }) => row(occurrence, progress))}</div>
        </section>
      )}
      {days.map((day) => {
        const near = daysBetween(today, day.date) <= 1
        return (
          <section key={day.date} aria-label={dayHeading(day.date, today)} className="space-y-2">
            <h2 className="flex items-baseline gap-2 text-sm font-semibold">
              {dayHeading(day.date, today)}
              {near && <span className="text-xs font-normal text-ink-faint">{formatEventDate(day.date, today)}</span>}
            </h2>
            <div className="space-y-2">{day.occurrences.map((occurrence) => row(occurrence))}</div>
          </section>
        )
      })}
      <div className="flex justify-center">{further}</div>
    </div>
  )
}
