import { addDays, daysBetween } from '@/core/utils/dates'
import type { CalendarEvent } from '../schema'
import type { CardShows } from '../settings'
import { lastHeldStartOf, nextOccurrence, spanOf } from './occurrences'

/** A countdown event, measured from today. */
export interface Countdown {
  event: CalendarEvent
  /** The day counted to: the next (or current) occurrence's first day — a passed event's last one not deleted. */
  date: string
  /** That occurrence's last day. */
  endDate: string
  /**
   * Calendar days from today to `date`: 0 today (and while under way).
   * For a passed event, minus the days since its last day — 0 for a series
   * with every time deleted, which never happened at all.
   */
  days: number
  /** Began before today and not over yet — a trip under way. */
  ongoing: boolean
  /**
   * Nothing of it is left: a one-off whose last day is behind us, or a
   * series that has ended. A series without an end never passes; it
   * counts to its next time round.
   */
  passed: boolean
}

/** Counted on local calendar days (date keys), so a clock change never makes a day go missing. */
export function countdownFor(event: CalendarEvent, today: string): Countdown {
  const next = nextOccurrence(event, today)
  if (next) {
    const days = daysBetween(today, next.date)
    return { event, date: next.date, endDate: next.endDate, days: Math.max(days, 0), ongoing: days < 0, passed: false }
  }
  const held = lastHeldStartOf(event)
  const date = held ?? event.date
  const endDate = addDays(date, spanOf(event))
  return { event, date, endDate, days: held ? Math.min(daysBetween(today, endDate), -1) : 0, ongoing: false, passed: true }
}

/** Nearest first: under way, then by days left; passed ones last, the most recent first. */
export function compareCountdowns(a: Countdown, b: Countdown): number {
  if (a.passed !== b.passed) return a.passed ? 1 : -1
  if (a.passed) return b.days - a.days || a.event.title.localeCompare(b.event.title)
  return Number(b.ongoing) - Number(a.ongoing) || a.days - b.days || a.event.title.localeCompare(b.event.title)
}

/** What a countdown says: 'Today!', 'Tomorrow', '23 days', 'Happening now', 'Passed 3 days ago' — 'Over' with no day. */
export function countdownLabel(countdown: Pick<Countdown, 'days' | 'ongoing' | 'passed'>): string {
  if (countdown.passed) {
    if (countdown.days >= 0) return 'Over'
    return countdown.days === -1 ? 'Passed yesterday' : `Passed ${-countdown.days} days ago`
  }
  if (countdown.ongoing) return 'Happening now'
  if (countdown.days === 0) return 'Today!'
  if (countdown.days === 1) return 'Tomorrow'
  return `${countdown.days} days`
}

/**
 * A countdown as a big figure over a small caption, for a list of them:
 * '23' 'days', 'Today', 'Now' 'under way', '3' 'days ago'.
 */
export function countdownFigure(countdown: Pick<Countdown, 'days' | 'ongoing' | 'passed'>): {
  figure: string
  caption: string
} {
  if (countdown.passed) {
    const ago = -countdown.days
    if (ago <= 0) return { figure: 'Over', caption: '' }
    return { figure: String(ago), caption: ago === 1 ? 'day ago' : 'days ago' }
  }
  if (countdown.ongoing) return { figure: 'Now', caption: 'under way' }
  if (countdown.days === 0) return { figure: 'Today', caption: '' }
  return { figure: String(countdown.days), caption: countdown.days === 1 ? 'day' : 'days' }
}

/**
 * The countdown the Calendar card features: the pinned one when the card
 * is set to it and it is still ahead, else the nearest still ahead.
 */
export function featuredCountdown(
  countdowns: Countdown[],
  cardShows: CardShows,
  pinnedId: string,
): Countdown | undefined {
  const ahead = countdowns.filter((countdown) => !countdown.passed).sort(compareCountdowns)
  const pinned = cardShows === 'pinned' ? ahead.find((countdown) => countdown.event.id === pinnedId) : undefined
  return pinned ?? ahead[0]
}

/** Why the card shows the one it features — the tag's tip. */
export function featuredWhy(pinnedId: string | undefined, featuredId: string | undefined): string {
  return featuredId !== undefined && pinnedId === featuredId
    ? 'Pinned to the Calendar card'
    : 'On the Calendar card as the nearest — pin another to show it instead'
}
