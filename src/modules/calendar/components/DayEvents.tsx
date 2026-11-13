import { CalendarPlus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { daysBetween, parseDateKey } from '@/core/utils/dates'
import { IconButton, LoadingState } from '@/design/components'
import { cn } from '@/design/cn'
import { dayHeading } from '../utils/format'
import type { Occurrence } from '../utils/occurrences'
import { progressOf } from '../utils/progress'
import { DeleteEvent } from './DeleteEvent'
import { EventRow } from './EventRow'

/** "Saturday, October 17" — with the year when it isn't this one. */
function longDate(date: string, today: string): string {
  return parseDateKey(date).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
}

/**
 * The day open on the month: its date (Today, Tomorrow and Yesterday say
 * so first, the date on a line of its own), a button to add on it with
 * every option, and its events — each opening its editor, which comes
 * back to `back`; a long one under way with its bar. Flat rows: it stands
 * inside a panel, beside the grid or under it.
 */
export function DayEvents({ date, today, occurrences, base, back, onChanged, className }: {
  date: string
  today: string
  /** The day's events; undefined while they load. */
  occurrences: Occurrence[] | undefined
  /** The module's base path. */
  base: string
  /** Where an editor opened from here returns to. */
  back: string
  /** After one was deleted, or its deletion undone. */
  onChanged: () => void
  className?: string
}) {
  const navigate = useNavigate()
  const now = new Date()
  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 pt-1 text-sm font-semibold text-ink">
          {Math.abs(daysBetween(today, date)) <= 1 ? (
            <>
              {dayHeading(date, today)}
              <span className="block text-xs font-normal text-ink-faint">{longDate(date, today)}</span>
            </>
          ) : (
            longDate(date, today)
          )}
        </h2>
        <IconButton
          size="sm"
          label="Add on this day, with every option"
          tipAlign="end"
          onClick={() => navigate(`${base}/new`, { state: { back, date } })}
        >
          <CalendarPlus className="size-4" />
        </IconButton>
      </div>
      {occurrences === undefined ? (
        <LoadingState />
      ) : occurrences.length === 0 ? (
        <p className="text-sm text-ink-soft">Nothing on this day — type it in above, or add one with every option.</p>
      ) : (
        <div className="-mx-2">
          {occurrences.map((occurrence) => (
            <EventRow
              key={`${occurrence.event.id}:${occurrence.date}`}
              occurrence={occurrence}
              today={today}
              base={base}
              back={back}
              progress={progressOf(occurrence, now)}
              actions={
                <DeleteEvent
                  event={occurrence.event}
                  date={occurrence.date}
                  look="row"
                  onDeleted={onChanged}
                  onUndone={onChanged}
                />
              }
              plain
            />
          ))}
        </div>
      )}
    </div>
  )
}
