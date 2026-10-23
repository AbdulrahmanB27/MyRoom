import { addDays, daysBetween, parseDateKey } from '@/core/utils/dates'
import { EVENT_REPEATS, type CalendarEvent } from '../schema'
import type { WeekStart } from '../settings'

/**
 * When events happen: the repeat rules, month grids and agenda grouping.
 * Pure date-key arithmetic (local 'YYYY-MM-DD' strings compare in calendar
 * order), so it tests without a clock and never meets daylight saving.
 */

/** One appearance of an event on the calendar — a repeating event has many. */
export interface Occurrence {
  event: CalendarEvent
  /** This occurrence's first day. */
  date: string
  /** Its last day: `date` again for a one-day event. */
  endDate: string
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Days in a month (1–12). */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

/**
 * The anchor's day of the month, `months` months on — the month's last day
 * when it is shorter (Jan 31 → Feb 28 → Mar 31). Always counted from the
 * anchor, never from the previous occurrence, so a 31st comes back after
 * February. Twelve months on is the yearly rule: Feb 29 → Feb 28.
 */
export function monthsAfter(anchor: string, months: number): string {
  const [year, month, day] = anchor.split('-').map(Number)
  const index = year * 12 + (month - 1) + months
  const y = Math.floor(index / 12)
  const m = index - y * 12 + 1
  return `${y}-${pad(m)}-${pad(Math.min(day, daysInMonth(y, m)))}`
}

/** Days an event lasts beyond its first: 0 for a one-day event. */
export function spanOf(event: Pick<CalendarEvent, 'date' | 'endDate'>): number {
  return event.endDate ? Math.max(0, daysBetween(event.date, event.endDate)) : 0
}

/** An unknown rule (an old or hand-edited import) is read as no repeat. */
function repeatOf(event: CalendarEvent) {
  return EVENT_REPEATS.includes(event.repeat) ? event.repeat : 'none'
}

/** The k-th occurrence's first day; k = 0 is the event's own date. */
function startOf(event: CalendarEvent, k: number): string {
  switch (repeatOf(event)) {
    case 'weekly':
      return addDays(event.date, 7 * k)
    case 'monthly':
      return monthsAfter(event.date, k)
    case 'yearly':
      return monthsAfter(event.date, 12 * k)
    default:
      return event.date
  }
}

/** A k at or just before the first occurrence starting on or after `earliest`: no walking from the anchor. */
function firstIndex(event: CalendarEvent, earliest: string): number {
  const [anchorYear, anchorMonth] = event.date.split('-').map(Number)
  const [year, month] = earliest.split('-').map(Number)
  switch (repeatOf(event)) {
    case 'weekly':
      return Math.max(0, Math.floor(daysBetween(event.date, earliest) / 7))
    case 'monthly':
      return Math.max(0, (year - anchorYear) * 12 + (month - anchorMonth) - 1)
    case 'yearly':
      return Math.max(0, year - anchorYear - 1)
    default:
      return 0
  }
}

/** More than any view asks for; only stops a loop on nonsense data. */
const MAX_STEPS = 1000

/** Every occurrence of one event that overlaps [from, to], both days included, in order. */
export function occurrencesOf(event: CalendarEvent, from: string, to: string): Occurrence[] {
  const span = spanOf(event)
  // An occurrence overlaps the range when it starts by `to` and ends on or after `from`.
  const earliest = addDays(from, -span)
  if (repeatOf(event) === 'none') {
    const overlaps = event.date >= earliest && event.date <= to
    return overlaps ? [{ event, date: event.date, endDate: addDays(event.date, span) }] : []
  }
  const found: Occurrence[] = []
  for (let k = firstIndex(event, earliest), steps = 0; steps < MAX_STEPS; k++, steps++) {
    const date = startOf(event, k)
    if (date > to) break
    if (date >= earliest) found.push({ event, date, endDate: addDays(date, span) })
  }
  return found
}

/** By first day; on the same day all-day events first, then by start time, then by title. */
export function compareOccurrences(a: Occurrence, b: Occurrence): number {
  return (
    a.date.localeCompare(b.date) ||
    Number(!a.event.allDay) - Number(!b.event.allDay) ||
    (a.event.startTime ?? '').localeCompare(b.event.startTime ?? '') ||
    a.event.title.localeCompare(b.event.title)
  )
}

/** Within one day's list: what began on an earlier day first, then as compareOccurrences. */
function compareOnDay(day: string) {
  return (a: Occurrence, b: Occurrence) => Number(a.date >= day) - Number(b.date >= day) || compareOccurrences(a, b)
}

/** Every occurrence of these events overlapping [from, to], in calendar order. */
export function occurrencesInRange(events: CalendarEvent[], from: string, to: string): Occurrence[] {
  return events.flatMap((event) => occurrencesOf(event, from, to)).sort(compareOccurrences)
}

/**
 * The occurrence under way today, or else the next to start — what a
 * countdown counts to. Undefined once a one-off is over.
 */
export function nextOccurrence(event: CalendarEvent, today: string): Occurrence | undefined {
  const span = spanOf(event)
  if (repeatOf(event) === 'none') {
    const endDate = addDays(event.date, span)
    return endDate >= today ? { event, date: event.date, endDate } : undefined
  }
  // From whichever is later, today or the first occurrence: a year and a
  // month covers the longest gap between two occurrences (yearly).
  const from = event.date > today ? event.date : today
  return occurrencesOf(event, today, addDays(from, 400 + span))[0]
}

/** 'YYYY-MM' of a date key. */
export const monthOf = (date: string) => date.slice(0, 7)

export function isMonthKey(value: string | undefined): value is string {
  return value !== undefined && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

/** The month `delta` months from a 'YYYY-MM'. */
export function shiftMonth(month: string, delta: number): string {
  return monthOf(monthsAfter(`${month}-01`, delta))
}

/** The days a month grid shows: whole weeks, from the week of the 1st to the week of the last day. */
export function monthGridDays(month: string, weekStartsOn: WeekStart): string[] {
  const first = `${month}-01`
  const weekday = parseDateKey(first).getDay()
  const lead = weekStartsOn === 'sunday' ? weekday : (weekday + 6) % 7
  const [year, monthNumber] = month.split('-').map(Number)
  const cells = Math.ceil((lead + daysInMonth(year, monthNumber)) / 7) * 7
  const start = addDays(first, -lead)
  return Array.from({ length: cells }, (_, index) => addDays(start, index))
}

/** Each day of [from, to] that has occurrences, with them — a multi-day one on every day it covers. */
export function occurrencesByDay(occurrences: Occurrence[], from: string, to: string): Map<string, Occurrence[]> {
  const byDay = new Map<string, Occurrence[]>()
  for (const occurrence of occurrences) {
    const last = occurrence.endDate < to ? occurrence.endDate : to
    for (let day = occurrence.date > from ? occurrence.date : from; day <= last; day = addDays(day, 1)) {
      const list = byDay.get(day)
      if (list) list.push(occurrence)
      else byDay.set(day, [occurrence])
    }
  }
  for (const [day, list] of byDay) list.sort(compareOnDay(day))
  return byDay
}

/** What one line of a day in the month grid draws. */
export type MonthLine =
  /** A one-day occurrence: a chip in its own cell. */
  | { kind: 'chip'; occurrence: Occurrence }
  /**
   * A multi-day occurrence, drawn once per week row as one band from its
   * first day in the row across `days` days; `continuesBefore` / `After`
   * when it runs on past the row's ends.
   */
  | { kind: 'band'; occurrence: Occurrence; days: number; continuesBefore: boolean; continuesAfter: boolean }
  /** The line a band drawn from an earlier day of the row runs over. */
  | { kind: 'under'; occurrence: Occurrence }
  /** Nothing here this day: kept so the lines under it stay level with their bands. */
  | null

/**
 * The lines each day of one week row draws, so an event over several days
 * keeps one line across the row and reads as one band. Multi-day occurrences
 * take lines first — earliest first, then longest — each the first line free
 * on every day it covers; one-day occurrences then fill the gaps they left,
 * in their day's order (all day first, then by time).
 */
export function weekLines(week: string[], byDay: Map<string, Occurrence[]>): MonthLine[][] {
  const first = week[0]
  const last = week[week.length - 1]
  const lines: MonthLine[][] = week.map(() => [])

  const multi = new Map<string, Occurrence>()
  for (const day of week) {
    for (const occurrence of byDay.get(day) ?? []) {
      if (occurrence.endDate > occurrence.date) multi.set(`${occurrence.event.id}:${occurrence.date}`, occurrence)
    }
  }
  const bands = [...multi.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || b.endDate.localeCompare(a.endDate) || compareOccurrences(a, b),
  )
  for (const occurrence of bands) {
    const from = Math.max(0, week.findIndex((day) => day >= occurrence.date))
    let to = week.length - 1
    while (to > from && week[to] > occurrence.endDate) to--
    let line = 0
    while (lines.slice(from, to + 1).some((list) => list[line] != null)) line++
    for (let index = from; index <= to; index++) {
      while (lines[index].length < line) lines[index].push(null)
      lines[index][line] =
        index === from
          ? {
              kind: 'band',
              occurrence,
              days: to - from + 1,
              continuesBefore: occurrence.date < first,
              continuesAfter: occurrence.endDate > last,
            }
          : { kind: 'under', occurrence }
    }
  }

  week.forEach((day, index) => {
    for (const occurrence of byDay.get(day) ?? []) {
      if (occurrence.endDate > occurrence.date) continue
      const gap = lines[index].indexOf(null)
      if (gap >= 0) lines[index][gap] = { kind: 'chip', occurrence }
      else lines[index].push({ kind: 'chip', occurrence })
    }
  })
  return lines
}

export interface AgendaDay {
  date: string
  occurrences: Occurrence[]
}

/**
 * Occurrences grouped by the day they are listed under: their first day,
 * or today for one already under way. Each shows once, however long.
 */
export function agendaDays(occurrences: Occurrence[], today: string): AgendaDay[] {
  const groups = new Map<string, Occurrence[]>()
  for (const occurrence of occurrences) {
    const day = occurrence.date < today ? today : occurrence.date
    const list = groups.get(day)
    if (list) list.push(occurrence)
    else groups.set(day, [occurrence])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({ date, occurrences: list.sort(compareOnDay(date)) }))
}
