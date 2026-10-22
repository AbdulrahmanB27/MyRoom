import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { todayKey } from '@/core/utils/dates'
import { createCalendarService } from '../services/calendar.service'
import { countdownLabel } from '../utils/countdown'
import { dayHeading, formatEventDate, formatTime } from '../utils/format'
import type { Occurrence } from '../utils/occurrences'

/** "Today · 3:00 PM", "Tomorrow", "Fri, Oct 17" — under way counts as today. */
function whenShort(occurrence: Occurrence, today: string): string {
  const day = dayHeading(occurrence.date < today ? today : occurrence.date, today)
  const { event } = occurrence
  return !event.allDay && event.startTime && occurrence.date >= today ? `${day} · ${formatTime(event.startTime)}` : day
}

/**
 * The card that keeps a day in view on the wallpaper: the featured
 * countdown big ("23 days", "Tomorrow", "Today!"), its title and date,
 * then the next few events.
 */
export function CalendarWidget() {
  const storage = useStorage()
  const card = useWidgetValue(() => createCalendarService(storage).getCardOverview(), [storage])
  const today = todayKey()

  if (card === undefined) {
    return <span className="block text-2xl font-semibold">–</span>
  }
  if (!card.hasEvents) {
    return (
      <span className="block">
        <span className="block text-sm font-medium">Nothing on the calendar yet</span>
        <span className="mt-0.5 block text-xs text-ink-soft">
          Add a day worth counting down to — a trip, a birthday, a deadline.
        </span>
      </span>
    )
  }

  const { featured, upcoming } = card
  return (
    <span className="block">
      {featured ? (
        <>
          <span className="block text-2xl font-semibold tabular-nums">{countdownLabel(featured)}</span>
          <span className="mt-0.5 flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: featured.event.color }}
            />
            <span className="truncate text-sm font-medium">{featured.event.title}</span>
          </span>
          <span className="block text-xs text-ink-soft">
            {formatEventDate(featured.date, today)}
            {featured.endDate !== featured.date && ` – ${formatEventDate(featured.endDate, today)}`}
          </span>
        </>
      ) : (
        <span className="block text-xs text-ink-soft">
          No countdown yet — turn on “Count down to this” on an event to keep it here.
        </span>
      )}
      {upcoming.length > 0 ? (
        <span className="mt-3 block space-y-1 border-t border-line pt-2">
          {upcoming.map((occurrence) => (
            <span key={`${occurrence.event.id}:${occurrence.date}`} className="flex items-center gap-2 text-xs">
              <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: occurrence.event.color }}
              />
              <span className="min-w-0 flex-1 truncate">{occurrence.event.title}</span>
              <span className="shrink-0 text-ink-soft">{whenShort(occurrence, today)}</span>
            </span>
          ))}
        </span>
      ) : (
        !featured && <span className="mt-2 block text-xs text-ink-faint">Nothing in the next two weeks.</span>
      )}
    </span>
  )
}
