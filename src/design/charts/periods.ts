import { addDays, dateKey, daysBetween, formatShortDate, parseDateKey } from '@/core/utils/dates'
import type { BarDatum } from './BarChart'

/** Values by day as bars a chart can hold: days up to a month, then weeks, then months. */
export type BucketUnit = 'day' | 'week' | 'month'

const month = new Intl.DateTimeFormat(undefined, { month: 'short' })
const monthYear = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long' })

export function bucketUnit(from: string, to: string): BucketUnit {
  const days = daysBetween(from, to) + 1
  return days <= 31 ? 'day' : days <= 190 ? 'week' : 'month'
}

/** Every bar of the range is there, empty ones as 0. Weeks are counted back from `to`, so the last is a full one. */
export function bucketDays(values: Record<string, number>, from: string, to: string, unit = bucketUnit(from, to)): BarDatum[] {
  const bars: BarDatum[] = []
  const span = daysBetween(from, to)
  if (span < 0) return bars
  let key = ''
  for (let i = 0; i <= span; i++) {
    const day = addDays(from, i)
    const weeksLeft = Math.floor((span - i) / 7)
    const next = unit === 'day' ? day : unit === 'week' ? String(weeksLeft) : day.slice(0, 7)
    if (next !== key) {
      key = next
      const end = addDays(to, -7 * weeksLeft)
      const date = parseDateKey(day)
      bars.push({
        key: day,
        value: 0,
        label: unit === 'month' ? month.format(date) : `${date.getMonth() + 1}/${date.getDate()}`,
        name: unit === 'day' ? formatShortDate(day)
          : unit === 'week' ? `${formatShortDate(day)} – ${formatShortDate(end)}` : monthYear.format(date),
      })
    }
    bars[bars.length - 1].value += values[day] ?? 0
  }
  return bars
}

/** Monday to Sunday, from (day, value) pairs: summed, or averaged over the pairs that fell on it. */
export function byWeekday(entries: Iterable<readonly [string, number]>, average = false): BarDatum[] {
  const sums = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }))
  for (const [day, value] of entries) {
    const slot = sums[(parseDateKey(day).getDay() + 6) % 7]
    slot.total += value
    slot.count++
  }
  return sums.map(({ total, count }, i) => {
    const date = new Date(2024, 0, 1 + i)
    return {
      key: String(i), label: weekday.format(date), name: weekdayLong.format(date),
      value: average && count ? total / count : total,
    }
  })
}

/** The calendar day a timestamp falls on here. */
export const localDay = (time: string | number) => dateKey(new Date(time))
