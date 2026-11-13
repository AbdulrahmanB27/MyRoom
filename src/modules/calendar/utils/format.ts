import { addDays, daysBetween, parseDateKey, todayKey } from '@/core/utils/dates'
import { usesTwelveHourClock } from '@/design/dateInput'
import type { WeekStart } from '../settings'
import { monthsAfter, nthOfMonth, repeatRuleOf, type Occurrence, type RepeatFields } from './occurrences'
import { minutesBetween, type Progress } from './progress'

/** "Fri, Oct 17" — with the year when it isn't today's. */
export function formatEventDate(date: string, today: string): string {
  return parseDateKey(date).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
}

/** "Oct 17" — with the year when it isn't today's. */
export function formatShortDay(date: string, today: string): string {
  return parseDateKey(date).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
}

/** '1 event', '3 events'. */
export const eventCount = (count: number) => (count === 1 ? '1 event' : `${count} events`)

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

/** 'HH:MM' small enough for a month cell: "3p", "9:30a" — or "15:00" where the clock runs to 24. */
export function compactTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  const mm = String(minutes).padStart(2, '0')
  if (!usesTwelveHourClock()) return `${hours}:${mm}`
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

/**
 * How long a run of days is, as one would say it: '3 days', '2 weeks',
 * '2 weeks, 3 days', '1 month', '3 months', '1 year' — and past eight
 * weeks, when it isn't whole months, 'About 4 months'.
 */
export function durationLabel(date: string, endDate: string): string {
  const days = daysBetween(date, endDate) + 1
  if (days < 14) return days === 1 ? '1 day' : `${days} days`
  // Whole months from the first day: Nov 12 to Feb 11 is 3 months.
  const after = addDays(endDate, 1)
  if (days >= 28 && after.slice(8) === date.slice(8)) {
    const months = (Number(after.slice(0, 4)) - Number(date.slice(0, 4))) * 12 + Number(after.slice(5, 7)) - Number(date.slice(5, 7))
    if (monthsAfter(date, months) === after) {
      if (months % 12 === 0) return months === 12 ? '1 year' : `${months / 12} years`
      return months === 1 ? '1 month' : `${months} months`
    }
  }
  if (days < 56) {
    const weeks = Math.floor(days / 7)
    const rest = days % 7
    return rest ? `${weeks} weeks, ${rest} ${rest === 1 ? 'day' : 'days'}` : `${weeks} weeks`
  }
  if (days < 548) return `About ${Math.round(days / 30.44)} months`
  return `About ${Math.round(days / 365.25)} years`
}

/**
 * Minutes from one 'HH:MM' to another `days` days later, in words: '45 min',
 * '1 h', '7 h' (23:00 to 06:00 the next day). Undefined when it isn't after.
 */
export function timeSpanLabel(start: string, end: string, days = 0): string | undefined {
  const total = minutesBetween(start, end, days)
  if (total <= 0) return undefined
  const hours = Math.floor(total / 60)
  const rest = total % 60
  return [hours ? `${hours} h` : '', rest ? `${rest} min` : ''].filter(Boolean).join(' ')
}

/** Where a long event under way stands: 'Day 12 of 40 · 28 days left', and on its last day 'last day' or when it ends. */
export function progressLabel(progress: Progress, occurrence: Occurrence): string {
  const { day, days, daysLeft } = progress
  const { event } = occurrence
  const left =
    daysLeft > 0
      ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
      : !event.allDay && event.endTime
        ? `ends ${formatTime(event.endTime)}`
        : 'last day'
  return `Day ${day} of ${days} · ${left}`
}

function ordinal(day: number): string {
  const teen = day % 100 >= 11 && day % 100 <= 13
  const suffix = teen ? 'th' : (({ 1: 'st', 2: 'nd', 3: 'rd' }) as Record<number, string>)[day % 10] ?? 'th'
  return `${day}${suffix}`
}

/** A weekday's name, 0 (Sunday) to 6: November 2026 starts on a Sunday. */
export function weekdayName(weekday: number, width: 'long' | 'short' | 'narrow' = 'long'): string {
  return new Date(2026, 10, 1 + weekday).toLocaleDateString(undefined, { weekday: width })
}

/** The weekdays in the order the reader's week runs. */
export function weekOrder(weekStartsOn: WeekStart): number[] {
  return weekStartsOn === 'sunday' ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0]
}

/** 'Tue', 'Tue and Thu', 'Mon, Wed and Fri'. */
function listOf(words: string[]): string {
  return words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
}

/** 'Every month', 'Every other month', 'Every 3 months'. */
function everyUnit(every: number, unit: string): string {
  if (every === 1) return `Every ${unit}`
  if (every === 2) return `Every other ${unit}`
  return `Every ${every} ${unit}s`
}

/**
 * The repeat rule in one line, with how it ends and what happens on days
 * some months lack: 'Every Tue and Thu until Dec 18', 'Every other Friday',
 * 'Every month on the last Friday, 10 times', 'Every month on the 31st —
 * the last day in shorter months'. Undefined for a one-off.
 */
export function repeatLabel(
  event: RepeatFields,
  { weekStartsOn = 'monday', today = todayKey() }: { weekStartsOn?: WeekStart; today?: string } = {},
): string | undefined {
  const rule = repeatRuleOf(event)
  const date = parseDateKey(event.date)
  const day = date.getDate()
  const weekday = weekdayName(date.getDay())
  let text: string
  let note = ''
  switch (rule.repeat) {
    case 'daily':
      text = rule.every === 1 ? 'Every day' : `Every ${rule.every} days`
      break
    case 'weekly': {
      const days = weekOrder(weekStartsOn).filter((d) => rule.days.includes(d))
      const workweek = days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))
      const on =
        days.length === 7
          ? 'every day'
          : workweek
            ? 'weekdays'
            : days.length === 1
              ? weekdayName(days[0])
              : listOf(days.map((d) => weekdayName(d, 'short')))
      if (rule.every === 1) text = days.length === 7 ? 'Every day' : workweek ? 'Every weekday' : `Every ${on}`
      else if (rule.every === 2 && days.length === 1) text = `Every other ${on}`
      else text = `${everyUnit(rule.every, 'week')} on ${on}`
      break
    }
    case 'monthly': {
      const where =
        rule.monthly === 'day'
          ? `the ${ordinal(day)}`
          : rule.monthly === 'nth'
            ? `the ${ordinal(nthOfMonth(event.date))} ${weekday}`
            : `the last ${weekday}`
      text = `${everyUnit(rule.every, 'month')} on ${where}`
      if (rule.monthly === 'day' && day > 28) note = ' — the last day in shorter months'
      break
    }
    case 'yearly': {
      const monthDay = date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
      text = `${everyUnit(rule.every, 'year')} on ${monthDay}`
      if (event.date.slice(5) === '02-29') note = ' — Feb 28 in other years'
      break
    }
    default:
      return undefined
  }
  const ends = rule.count
    ? rule.count === 1
      ? ', once'
      : `, ${rule.count} times`
    : rule.until
      ? ` until ${formatShortDay(rule.until, today)}`
      : ''
  return `${text}${ends}${note}`
}
