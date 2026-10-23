import { addDays, parseDateKey } from '@/core/utils/dates'
import type { CalendarEvent } from '../schema'
import type { Occurrence } from './occurrences'

/** "Fri, Oct 17" — with the year when it isn't today's. */
export function formatEventDate(date: string, today: string): string {
  return parseDateKey(date).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
}

/** 'Today', 'Tomorrow', 'Yesterday' — else the date. */
export function dayHeading(date: string, today: string): string {
  if (date === today) return 'Today'
  if (date === addDays(today, 1)) return 'Tomorrow'
  if (date === addDays(today, -1)) return 'Yesterday'
  return formatEventDate(date, today)
}

/** 'HH:MM' on the reader's clock: "3:00 PM", or "15:00". */
export function formatTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

let twelveHourClock: boolean | undefined

/** Whether the reader's clock says AM and PM. */
function usesTwelveHours(): boolean {
  twelveHourClock ??= new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 ?? false
  return twelveHourClock
}

/** 'HH:MM' small enough for a month cell: "3p", "9:30a" — or "15:00" where the clock runs to 24. */
export function compactTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  const mm = String(minutes).padStart(2, '0')
  if (!usesTwelveHours()) return `${hours}:${mm}`
  const twelve = hours % 12 === 0 ? 12 : hours % 12
  return `${twelve}${minutes ? `:${mm}` : ''}${hours < 12 ? 'a' : 'p'}`
}

/** When an occurrence happens: "All day", "3:00 PM – 4:30 PM", "Fri, Oct 17 – Sun, Oct 19". */
export function whenLabel(occurrence: Occurrence, today: string): string {
  const { event, date, endDate } = occurrence
  const start = event.allDay || !event.startTime ? '' : formatTime(event.startTime)
  const end = event.allDay || !event.endTime ? '' : formatTime(event.endTime)
  if (date === endDate) return start ? (end ? `${start} – ${end}` : start) : 'All day'
  const from = [formatEventDate(date, today), start].filter(Boolean).join(', ')
  const to = [formatEventDate(endDate, today), end].filter(Boolean).join(', ')
  return `${from} – ${to}`
}

function ordinal(day: number): string {
  const teen = day % 100 >= 11 && day % 100 <= 13
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th'
  return `${day}${suffix}`
}

/** The repeat rule in words, with what happens on days some months lack. Undefined for a one-off. */
export function repeatLabel(event: Pick<CalendarEvent, 'date' | 'repeat'>): string | undefined {
  const date = parseDateKey(event.date)
  const day = date.getDate()
  switch (event.repeat) {
    case 'weekly':
      return `Every ${date.toLocaleDateString(undefined, { weekday: 'long' })}`
    case 'monthly':
      return `Every month on the ${ordinal(day)}${day > 28 ? ' — the last day in shorter months' : ''}`
    case 'yearly': {
      const monthDay = date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
      return `Every year on ${monthDay}${event.date.slice(5) === '02-29' ? ' — Feb 28 in other years' : ''}`
    }
    default:
      return undefined
  }
}
