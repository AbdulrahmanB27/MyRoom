import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { todayKey } from '@/core/utils/dates'
import { EventProgress } from '../components/EventProgress'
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

/** A dot in the event's colour, then its title. */
function Title({ color, title }: { color: string; title: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="truncate text-sm font-medium">{title}</span>
    </span>
  )
}

/**
 * The card that keeps a day in view on the wallpaper: the featured
 * countdown big ("23 days", "Tomorrow", "Today!"), its title and date;
 * the long event under way with its bar ("Day 12 of 40 · 28 days left") —
 * under the countdown when it is the same event; then the next few events.
 * Home and the clear-mode cards draw this same card.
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

  const { featured, underWay, upcoming } = card
  const underFeatured =
    underWay && featured && underWay.occurrence.event.id === featured.event.id && underWay.occurrence.date === featured.date
  return (
    <span className="block">
      {featured ? (
        <>
          <span className="block text-2xl font-semibold tabular-nums">{countdownLabel(featured)}</span>
          <span className="mt-0.5 block">
            <Title color={featured.event.color} title={featured.event.title} />
          </span>
          <span className="block text-xs text-ink-soft">
            {formatEventDate(featured.date, today)}
            {featured.endDate !== featured.date && ` – ${formatEventDate(featured.endDate, today)}`}
          </span>
          {underFeatured && <EventProgress occurrence={underWay.occurrence} progress={underWay.progress} className="mt-2" />}
        </>
      ) : (
        !underWay && upcoming.length === 0 && (
          <span className="block text-xs text-ink-soft">
            No countdown yet — turn on “Count down to this” on an event to keep it here.
          </span>
        )
      )}
      {underWay && !underFeatured && (
        <span className={featured ? 'mt-3 block border-t border-line pt-2' : 'block'}>
          <span className="block text-2xs font-medium text-ink-soft">Under way</span>
          <span className="mt-0.5 block">
            <Title color={underWay.occurrence.event.color} title={underWay.occurrence.event.title} />
          </span>
          <EventProgress occurrence={underWay.occurrence} progress={underWay.progress} className="mt-1.5" />
        </span>
      )}
      {upcoming.length > 0 ? (
        <span className={featured || underWay ? '@container block space-y-1 mt-3 border-t border-line pt-2' : '@container block space-y-1'}>
          {!featured && !underWay && <span className="block text-2xs font-medium text-ink-soft">Up next</span>}
          {upcoming.map((occurrence) => (
            <span key={`${occurrence.event.id}:${occurrence.date}`} className="flex items-center gap-2 text-xs @max-[13rem]:grid @max-[13rem]:grid-cols-[auto_minmax(0,1fr)] @max-[13rem]:gap-y-0">
              <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: occurrence.event.color }}
              />
              <span className="min-w-0 flex-1 truncate">{occurrence.event.title}</span>
              <span className="shrink-0 text-ink-soft @max-[13rem]:col-start-2">{whenShort(occurrence, today)}</span>
            </span>
          ))}
        </span>
      ) : (
        !featured && !underWay && <span className="mt-2 block text-xs text-ink-faint">Nothing in the next two weeks.</span>
      )}
    </span>
  )
}
