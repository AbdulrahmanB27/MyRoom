import { addDays, parseDateKey } from '@/core/utils/dates'
import { HOURS_PER_DAY } from '../schema'

/** Monday of the week containing the given date. */
export function weekStart(date: string): string {
  return addDays(date, -((parseDateKey(date).getDay() + 6) % 7))
}

/** Minutes between two 'HH:MM' clock times, crossing midnight if needed. */
export function sleepMinutes(start: string, end: string): number | undefined {
  const parse = (value: string): number | undefined => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
    if (!match) return undefined
    const hours = Number(match[1])
    const minutes = Number(match[2])
    if (hours > 23 || minutes > 59) return undefined
    return hours * 60 + minutes
  }
  const startMin = parse(start)
  const endMin = parse(end)
  if (startMin === undefined || endMin === undefined) return undefined
  return (endMin - startMin + 24 * 60) % (24 * 60)
}

export function formatHours(minutes: number): string {
  const hours = minutes / 60
  return `${hours.toFixed(hours % 1 === 0 ? 0 : 1)}h`
}

/** Minutes as hours and minutes: '7h 30m', '8h', '45m'. */
export function formatDuration(minutes: number): string {
  const whole = Math.round(Math.abs(minutes))
  const hours = Math.floor(whole / 60)
  const rest = whole % 60
  return hours === 0 ? `${rest}m` : rest === 0 ? `${hours}h` : `${hours}h ${rest}m`
}

/** Compact clock label for an hour row: '12 AM', '9 AM', '12 PM', '11 PM'. */
export function formatHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24
  const twelve = h % 12 === 0 ? 12 : h % 12
  return `${twelve} ${h < 12 ? 'AM' : 'PM'}`
}

/**
 * The clock hours of one calendar date that a sleep range covers, by the
 * majority-of-hour rule. The day column is literal clock time, so an
 * overnight range paints both its late-evening tail (bedtime → midnight)
 * and its morning head (midnight → wake) on the same column.
 */
export function sleepHoursOnDate(sleepStart: string, sleepEnd: string): number[] {
  const parse = (value: string): number | undefined => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
    if (!match) return undefined
    const hours = Number(match[1])
    const minutes = Number(match[2])
    if (hours > 23 || minutes > 59) return undefined
    return hours * 60 + minutes
  }
  const start = parse(sleepStart)
  const end = parse(sleepEnd)
  if (start === undefined || end === undefined || start === end) return []
  const asleepAt = (minute: number) =>
    start < end ? minute >= start && minute < end : minute >= start || minute < end
  const hours: number[] = []
  for (let h = 0; h < HOURS_PER_DAY; h++) {
    let asleep = 0
    for (let m = 0; m < 60; m++) {
      if (asleepAt(h * 60 + m)) asleep++
    }
    if (asleep > 30) hours.push(h)
  }
  return hours
}
