import { addDays, dateKey, daysBetween, parseDateKey } from '@/core/utils/dates'
import type { Occurrence } from './occurrences'

/**
 * How far through a long event we are: a trip, a course, a project that
 * runs over many days. Long means a day or more (isLong); one under way
 * shows a bar of the share of its span gone by and which day it is.
 */
export interface Progress {
  /** 0–1 of the span gone by: by days for an all-day event, by the clock for a timed one. */
  share: number
  /** Which of its days today is, from 1. */
  day: number
  /** How many days it covers. */
  days: number
  /** Its days after today: 0 on its last. */
  daysLeft: number
}

/** Minutes in a day: a timed event shorter than this reads by the clock, even over midnight. */
export const MINUTES_A_DAY = 24 * 60

/** Minutes from a start time to an end time `days` calendar days later (wall-clock, as the event is written). */
export function minutesBetween(startTime: string, endTime: string, days = 0): number {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
  return days * MINUTES_A_DAY + minutes(endTime) - minutes(startTime)
}

/**
 * A long event: over more than one day, and — when timed with an end —
 * 24 hours or more. A night flight from 23:00 to 06:00 ends the next day
 * but isn't long: it says its hours, not "Day 1 of 2".
 */
export function isLong(occurrence: Occurrence): boolean {
  const { event, date, endDate } = occurrence
  if (endDate <= date) return false
  if (event.allDay || !event.startTime || !event.endTime) return true
  return minutesBetween(event.startTime, event.endTime, daysBetween(date, endDate)) >= MINUTES_A_DAY
}

/** A local date key and 'HH:MM' as the moment it names. */
function moment(date: string, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number)
  const at = parseDateKey(date)
  at.setHours(hours, minutes, 0, 0)
  return at
}

/**
 * Where a long occurrence stands at `now` — undefined when it isn't long,
 * or not under way: not begun (a timed one before its start time) or
 * over. An all-day one runs through its last day and its share counts
 * days (day 12 of 40 is 30%); a timed one runs from its start time to its
 * end time on the last day (the end of that day without one) and its
 * share follows the clock — real elapsed time, so a clock change on the
 * way neither adds nor loses any.
 */
export function progressOf(occurrence: Occurrence, now: Date): Progress | undefined {
  if (!isLong(occurrence)) return undefined
  const { event, date, endDate } = occurrence
  const today = dateKey(now)
  const days = daysBetween(date, endDate) + 1
  let share: number
  if (event.allDay || !event.startTime) {
    if (today < date || today > endDate) return undefined
    share = (daysBetween(date, today) + 1) / days
  } else {
    const start = moment(date, event.startTime)
    const end = event.endTime ? moment(endDate, event.endTime) : parseDateKey(addDays(endDate, 1))
    if (now < start || now >= end || end <= start) return undefined
    share = (now.getTime() - start.getTime()) / (end.getTime() - start.getTime())
  }
  const day = daysBetween(date, today) + 1
  return { share: Math.min(1, Math.max(0, share)), day, days, daysLeft: days - day }
}

/**
 * Whether an occurrence is over at `now`: an all-day one after its last
 * day; a timed one past its end time — past its start time when it has no
 * end and is one day, else the end of its last day.
 */
export function hasEnded(occurrence: Occurrence, now: Date): boolean {
  const { event, date, endDate } = occurrence
  if (event.allDay || !event.startTime) return dateKey(now) > endDate
  if (event.endTime) return now > moment(endDate, event.endTime)
  return endDate === date ? now > moment(date, event.startTime) : dateKey(now) > endDate
}
