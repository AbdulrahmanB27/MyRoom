import { addDays, daysBetween, parseDateKey } from '@/core/utils/dates'
import {
  EVENT_REPEATS,
  MAX_REPEAT_COUNT,
  MAX_REPEAT_EVERY,
  MONTHLY_RULES,
  type CalendarEvent,
  type EventRepeat,
  type MonthlyRule,
} from '../schema'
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

/** 0 (Sunday) to 6 of a date key. */
export const weekdayOf = (date: string) => parseDateKey(date).getDay()

/** Which of its weekday in the month a day is: the 8th–14th are the 2nd; the 29th on, the 5th. */
export const nthOfMonth = (date: string) => Math.ceil(Number(date.slice(8)) / 7)

/** Whether a day is its month's last of that weekday — a week later is another month. */
export const isLastOfMonth = (date: string) => addDays(date, 7).slice(0, 7) !== date.slice(0, 7)

/** The first day of the week a date falls in. */
export function weekStartOf(date: string, weekStartsOn: WeekStart = 'monday'): string {
  const first = weekStartsOn === 'sunday' ? 0 : 1
  return addDays(date, -((weekdayOf(date) - first + 7) % 7))
}

/** A repeat rule as the occurrences read it: every part present, odd values (an old record, a hand edit) made sane. */
export interface RepeatRule {
  repeat: EventRepeat
  every: number
  /** Weekly: the weekdays, ascending from Sunday. */
  days: number[]
  monthly: MonthlyRule
  until?: string
  count?: number
  skip: Set<string>
}

export type RepeatFields = Pick<
  CalendarEvent,
  'date' | 'repeat' | 'repeatEvery' | 'repeatDays' | 'repeatMonthly' | 'repeatUntil' | 'repeatCount' | 'skipDates'
>

const isWeekday = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 6
const whole = (value: unknown, max: number) =>
  Number.isInteger(value) && (value as number) >= 1 ? Math.min(value as number, max) : undefined

/**
 * The event's repeat rule, read leniently: an unknown rule is no repeat, no
 * weekdays are the first date's, an every that is not a whole number is 1,
 * an end before the first day is no end. A 5th weekday (the 29th on) isn't
 * in every month, so 'nth' there reads as the last.
 */
export function repeatRuleOf(event: RepeatFields): RepeatRule {
  const repeat = EVENT_REPEATS.includes(event.repeat) ? event.repeat : 'none'
  const days = Array.isArray(event.repeatDays)
    ? [...new Set(event.repeatDays.filter(isWeekday))].sort((a, b) => a - b)
    : []
  let monthly = MONTHLY_RULES.includes(event.repeatMonthly as MonthlyRule) ? (event.repeatMonthly as MonthlyRule) : 'day'
  if (monthly === 'nth' && nthOfMonth(event.date) > 4) monthly = 'last'
  return {
    repeat,
    every: whole(event.repeatEvery, MAX_REPEAT_EVERY) ?? 1,
    days: days.length > 0 ? days : [weekdayOf(event.date)],
    monthly,
    until: typeof event.repeatUntil === 'string' && event.repeatUntil >= event.date ? event.repeatUntil : undefined,
    count: whole(event.repeatCount, MAX_REPEAT_COUNT),
    skip: new Set(Array.isArray(event.skipDates) ? event.skipDates : []),
  }
}

/** year × 12 + month − 1 of a date key. */
const monthIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1

/** The day a monthly rule anchored at `anchor` lands on in month `index` (year × 12 + month − 1). */
function monthlyDay(anchor: string, rule: MonthlyRule, index: number): string {
  if (rule === 'day') return monthsAfter(anchor, index - monthIndex(anchor))
  const year = Math.floor(index / 12)
  const month = index - year * 12 + 1
  const prefix = `${year}-${pad(month)}`
  // The month's first day of the anchor's weekday, then the nth — or the last there is.
  const first = 1 + ((weekdayOf(anchor) - weekdayOf(`${prefix}-01`) + 7) % 7)
  const day =
    rule === 'nth'
      ? first + 7 * (nthOfMonth(anchor) - 1)
      : first + 7 * Math.floor((daysInMonth(year, month) - first) / 7)
  return `${prefix}-${pad(day)}`
}

/**
 * The series in periods — days, weeks, months or years, `every` of them
 * apart — each holding one start or (weekly) several. Period 0 holds the
 * first date, and nothing before the first date ever counts. Weeks run
 * Monday to Sunday here whatever the week-start setting (ISO weeks, the
 * iCalendar default), so a display preference never moves a saved series
 * and 'every 2 weeks on Sat and Sun' is always a weekend.
 */
function periodsOf(event: RepeatFields, rule: RepeatRule) {
  const anchor = event.date
  const firstWeek = weekStartOf(anchor, 'monday')
  return {
    /** Period `p`'s starts, in order, the ones before the first date left out. */
    starts(p: number): string[] {
      switch (rule.repeat) {
        case 'daily':
          return [addDays(anchor, p * rule.every)]
        case 'weekly': {
          const week = addDays(firstWeek, 7 * rule.every * p)
          return rule.days
            .map((day) => addDays(week, (day + 6) % 7))
            .sort()
            .filter((date) => date >= anchor)
        }
        case 'monthly':
          return [monthlyDay(anchor, rule.monthly, monthIndex(anchor) + rule.every * p)].filter((date) => date >= anchor)
        case 'yearly':
          return [monthsAfter(anchor, 12 * rule.every * p)]
        default:
          return p === 0 ? [anchor] : []
      }
    },
    /** A period at or before the one holding `date`: where a search from `date` begins, with no walk from the first. */
    at(date: string): number {
      if (date <= anchor) return 0
      switch (rule.repeat) {
        case 'daily':
          return Math.floor(daysBetween(anchor, date) / rule.every)
        case 'weekly':
          return Math.floor(daysBetween(firstWeek, date) / (7 * rule.every))
        case 'monthly':
          return Math.floor((monthIndex(date) - monthIndex(anchor)) / rule.every)
        case 'yearly':
          return Math.floor((Number(date.slice(0, 4)) - Number(anchor.slice(0, 4))) / rule.every)
        default:
          return 0
      }
    },
  }
}

/** More periods than any view walks through; only stops a loop on nonsense data. */
const MAX_PERIODS = 20_000

/**
 * The day the series' last occurrence starts, when it ends: the last start
 * on or before `repeatUntil`, or the `repeatCount`-th (deleted ones
 * counted, as they were meant to be there), whichever comes first. A
 * one-off's own date; undefined for a series that never ends.
 */
export function lastStartOf(event: RepeatFields): string | undefined {
  const rule = repeatRuleOf(event)
  if (rule.repeat === 'none') return event.date
  if (rule.until === undefined && rule.count === undefined) return undefined
  const series = periodsOf(event, rule)
  const { until } = rule
  if (rule.count === undefined && until !== undefined) {
    // Back from the period holding the last day to the first that has a start by then.
    for (let p = series.at(until); p >= 0; p--) {
      const last = series.starts(p).filter((date) => date <= until).at(-1)
      if (last) return last
    }
    return event.date
  }
  let seen = 0
  let last = event.date
  for (let p = 0; p < MAX_PERIODS; p++) {
    for (const date of series.starts(p)) {
      if (rule.until !== undefined && date > rule.until) return last
      last = date
      if (++seen === rule.count) return date
    }
  }
  return last
}

/**
 * The last start the series still has — its last one, or the one before
 * when that was deleted ("Delete this one"): where a series that is over
 * last happened. Undefined for a series without an end, or with every
 * start deleted.
 */
export function lastHeldStartOf(event: RepeatFields): string | undefined {
  const last = lastStartOf(event)
  const rule = repeatRuleOf(event)
  if (last === undefined || rule.repeat === 'none') return last
  const series = periodsOf(event, rule)
  for (let p = series.at(last); p >= 0; p--) {
    const held = series
      .starts(p)
      .filter((date) => date <= last && !rule.skip.has(date))
      .at(-1)
    if (held) return held
  }
  return undefined
}

/** Every start of the series on or after `earliest`, in order — deleted ones left out, none past its end. */
function* startsFrom(event: RepeatFields, earliest: string): Generator<string> {
  const rule = repeatRuleOf(event)
  if (rule.repeat === 'none') {
    if (event.date >= earliest) yield event.date
    return
  }
  const series = periodsOf(event, rule)
  const last = rule.until !== undefined || rule.count !== undefined ? lastStartOf(event) : undefined
  for (let p = series.at(earliest), steps = 0; steps < MAX_PERIODS; p++, steps++) {
    for (const date of series.starts(p)) {
      if (last !== undefined && date > last) return
      if (date >= earliest && !rule.skip.has(date)) yield date
    }
  }
}

/** Every occurrence of one event that overlaps [from, to], both days included, in order. */
export function occurrencesOf(event: CalendarEvent, from: string, to: string): Occurrence[] {
  const span = spanOf(event)
  const found: Occurrence[] = []
  // An occurrence overlaps the range when it starts by `to` and ends on or after `from`.
  for (const date of startsFrom(event, addDays(from, -span))) {
    if (date > to) break
    found.push({ event, date, endDate: addDays(date, span) })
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
 * The occurrence under way today, or else the next to start, however far
 * off — what a countdown counts to. Undefined once a one-off, or a series
 * with an end, is over.
 */
export function nextOccurrence(event: CalendarEvent, today: string): Occurrence | undefined {
  const span = spanOf(event)
  // Whatever started up to `span` days back still runs today.
  const date: string | undefined = startsFrom(event, addDays(today, -span)).next().value
  return date === undefined ? undefined : { event, date, endDate: addDays(date, span) }
}

/** Whether an occurrence of the series starts on `date` — one not deleted, not past its end. */
export function startsOn(event: RepeatFields, date: string): boolean {
  return startsFrom(event, date).next().value === date
}

/** Whether the series still happens at all: some start not deleted. */
export function hasAnyOccurrence(event: RepeatFields): boolean {
  return !startsFrom(event, event.date).next().done
}

/** Whether the series happens on some day other than `date` — else deleting "this one" is deleting the event. */
export function hasOtherOccurrence(event: RepeatFields, date: string): boolean {
  for (const start of startsFrom(event, event.date)) if (start !== date) return true
  return false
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

/** A week row of the month grid: each day's thin stripes, and its lines. */
export interface WeekRow {
  /**
   * Long events running on from an earlier row: bands drawn thin and
   * untitled in their colour, kept level across the row like the lines.
   */
  stripes: MonthLine[][]
  /** Titled bands and one-day chips. */
  lines: MonthLine[][]
  /**
   * How many of the top lines name events already running when the grid
   * begins (its first row only): the row grows by them, so the days below
   * keep their own lines.
   */
  named: number
}

/**
 * The lines each day of one week row draws, so an event over several days
 * keeps one line across the row and reads as one band. A multi-day event
 * is titled in the row it starts in, on at most `titled` lines; the grid's
 * first row also names up to `titled` events already running, on top lines
 * of their own (`named`). Elsewhere a multi-day event is a thin stripe, so
 * a trip and a course running all month never push the days' own events
 * into "+N more". Bands and stripes take their lines first — earliest
 * first, then longest — each the first free on every day it covers;
 * one-day occurrences then fill the gaps the bands left, in their day's
 * order (all day first, then by time).
 */
export function weekLines(
  week: string[],
  byDay: Map<string, Occurrence[]>,
  { firstRow = false, titled = Infinity }: { firstRow?: boolean; titled?: number } = {},
): WeekRow {
  const first = week[0]
  const last = week[week.length - 1]
  const lines: MonthLine[][] = week.map(() => [])
  const stripes: MonthLine[][] = week.map(() => [])

  const multi = new Map<string, Occurrence>()
  for (const day of week) {
    for (const occurrence of byDay.get(day) ?? []) {
      if (occurrence.endDate > occurrence.date) multi.set(`${occurrence.event.id}:${occurrence.date}`, occurrence)
    }
  }
  const byStart = (a: Occurrence, b: Occurrence) =>
    a.date.localeCompare(b.date) || b.endDate.localeCompare(a.endDate) || compareOccurrences(a, b)
  const bands = [...multi.values()].sort(byStart)
  const running = bands.filter((occurrence) => occurrence.date < first)
  const named = firstRow ? running.slice(0, titled) : []

  /** Its first and last day's place in the row. */
  const reach = (occurrence: Occurrence): [number, number] => {
    const from = Math.max(0, week.findIndex((day) => day >= occurrence.date))
    let to = week.length - 1
    while (to > from && week[to] > occurrence.endDate) to--
    return [from, to]
  }
  /** The first line of `rows` free on every day from `from` to `to`. */
  const freeLine = (rows: MonthLine[][], [from, to]: [number, number]) => {
    let line = 0
    while (rows.slice(from, to + 1).some((list) => list[line] != null)) line++
    return line
  }
  const place = (rows: MonthLine[][], line: number, [from, to]: [number, number], occurrence: Occurrence) => {
    for (let index = from; index <= to; index++) {
      while (rows[index].length < line) rows[index].push(null)
      rows[index][line] =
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

  const striped = running.filter((occurrence) => !named.includes(occurrence))
  for (const occurrence of [...named, ...bands.filter((band) => band.date >= first)]) {
    const days = reach(occurrence)
    const line = freeLine(lines, days)
    if (named.includes(occurrence) || line < named.length + titled) place(lines, line, days, occurrence)
    else striped.push(occurrence)
  }
  // In calendar order, so a stripe keeps its place from row to row.
  for (const occurrence of striped.sort(byStart)) {
    const days = reach(occurrence)
    place(stripes, freeLine(stripes, days), days, occurrence)
  }
  // As many stripes on every day as the row has, so the lines under them stay level.
  const height = Math.max(...stripes.map((list) => list.length))
  for (const list of stripes) while (list.length < height) list.push(null)

  week.forEach((day, index) => {
    for (const occurrence of byDay.get(day) ?? []) {
      if (occurrence.endDate > occurrence.date) continue
      const gap = lines[index].indexOf(null)
      if (gap >= 0) lines[index][gap] = { kind: 'chip', occurrence }
      else lines[index].push({ kind: 'chip', occurrence })
    }
  })
  return { stripes, lines, named: named.length }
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
