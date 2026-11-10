import { addDays, dateKey, daysBetween, isDateKey, parseDateKey } from '@/core/utils/dates'

/**
 * What DateField and TimeField read from what is typed, and how they show
 * a value. Dates are local 'YYYY-MM-DD' keys and times 'HH:MM' (24-hour),
 * the shapes the modules store; the words around them follow the reader's
 * locale.
 */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const pad = (n: number) => String(n).padStart(2, '0')

/** A month from its name or a prefix of three letters or more: 'nov', 'november', 'sept'. */
function monthOf(word: string): number | undefined {
  if (word.length < 3) return undefined
  const index = MONTHS.findIndex((month) => word.startsWith(month))
  return index < 0 ? undefined : index
}

/** A weekday from its name or a prefix of two letters or more: 'fr', 'fri', 'friday', 'thurs'. */
function weekdayOf(word: string): number | undefined {
  if (word.length < 2) return undefined
  const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  // 'thurs' and 'tues' are prefixes; 'weds' only starts like one.
  const index = names.findIndex(
    (name) => name.startsWith(word) || (word.length > 3 && word.startsWith(name.slice(0, 3))),
  )
  return index < 0 ? undefined : index
}

/** The key for a year, month (0–11) and day, or undefined when there is no such day (Feb 30). */
function keyOf(year: number, month: number, day: number): string | undefined {
  const key = `${year}-${pad(month + 1)}-${pad(day)}`
  return isDateKey(key) ? key : undefined
}

/** A day and month with no year: the one nearest today — Nov 3 typed on Nov 10 is last week, Jan 5 is next year's. */
function nearestYear(month: number, day: number, today: string): string | undefined {
  const year = parseDateKey(today).getFullYear()
  const candidates = [year - 1, year, year + 1].flatMap((y) => keyOf(y, month, day) ?? [])
  if (candidates.length === 0) return undefined
  return candidates.reduce((best, key) =>
    Math.abs(daysBetween(today, key)) < Math.abs(daysBetween(today, best)) ? key : best,
  )
}

function fullYear(text: string): number {
  const year = Number(text)
  return text.length <= 2 ? 2000 + year : year
}

let numericOrder: 'md' | 'dm' | undefined

/** Whether the reader writes the month or the day first in 11/12 (from the locale). */
function monthFirst(): boolean {
  numericOrder ??= (() => {
    const parts = new Intl.DateTimeFormat(undefined).formatToParts(new Date(2026, 10, 12))
    const month = parts.findIndex((part) => part.type === 'month')
    const day = parts.findIndex((part) => part.type === 'day')
    return day >= 0 && month > day ? 'dm' : 'md'
  })()
  return numericOrder === 'md'
}

/**
 * A typed date as a key, or undefined when it can't be read. `today` is
 * the key it is read against. Understood:
 * - words: 'today', 'tomorrow' ('tom', 'tmrw'), 'yesterday'
 * - a weekday: 'fri' is the next Friday (today on a Friday), 'next fri' the one after
 * - offsets: '+3', '-1', '+2w', '+1m'
 * - ISO: '2026-11-12', '2026/11/12'
 * - numbers in the reader's order: '11/12', '11/12/26', '11.12.2026'
 * - month names: 'Nov 12', '12 November', 'Nov 12, 2026', 'Tue, Nov 10, 2026'
 * - a day alone: '12' (the 12th nearest today)
 * A date without a year is the one nearest today.
 */
export function parseDateInput(text: string, today: string): string | undefined {
  const input = text.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!input) return undefined

  if (input === 'today' || input === 'tod' || input === 'now') return today
  if (['tomorrow', 'tom', 'tmr', 'tmrw', 'tomorow'].includes(input)) return addDays(today, 1)
  if (input === 'yesterday' || input === 'yest') return addDays(today, -1)

  const offset = /^([+-])\s*(\d{1,4})\s*(d|days?|w|wks?|weeks?|m|mos?|months?)?$/.exec(input)
  if (offset) {
    const amount = Number(offset[2]) * (offset[1] === '-' ? -1 : 1)
    const unit = offset[3]?.[0] ?? 'd'
    if (unit === 'w') return addDays(today, amount * 7)
    if (unit === 'm') {
      const date = parseDateKey(today)
      const target = new Date(date.getFullYear(), date.getMonth() + amount, 1)
      const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
      return dateKey(new Date(target.getFullYear(), target.getMonth(), Math.min(date.getDate(), last)))
    }
    return addDays(today, amount)
  }

  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(input)
  if (iso) return keyOf(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))

  const numeric = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(input)
  if (numeric) {
    const [first, second] = [Number(numeric[1]), Number(numeric[2])]
    const [month, day] = monthFirst() ? [first, second] : [second, first]
    if (numeric[3]) return keyOf(fullYear(numeric[3]), month - 1, day)
    return nearestYear(month - 1, day, today)
  }

  if (/^\d{1,2}$/.test(input)) {
    // The day of the month nearest today: the 12th of this month, or of the last or next.
    const date = parseDateKey(today)
    const day = Number(input)
    const candidates = [-1, 0, 1].flatMap((shift) => {
      const month = new Date(date.getFullYear(), date.getMonth() + shift, 1)
      return keyOf(month.getFullYear(), month.getMonth(), day) ?? []
    })
    if (candidates.length === 0) return undefined
    return candidates.reduce((best, key) =>
      Math.abs(daysBetween(today, key)) < Math.abs(daysBetween(today, best)) ? key : best,
    )
  }

  const words = input.replace(/[,.]/g, ' ').split(' ').filter(Boolean)
  const monthIndex = words.findIndex((word) => monthOf(word) !== undefined)
  if (monthIndex >= 0) {
    // 'nov 12', '12 nov', 'nov 12 2026', 'tue nov 10 2026' — a weekday beside it is only decoration.
    const month = monthOf(words[monthIndex])!
    const numbers = words.filter((word, index) => index !== monthIndex && /^\d+(st|nd|rd|th)?$/.test(word))
    const rest = words.filter((word, index) => index !== monthIndex && !/^\d+(st|nd|rd|th)?$/.test(word))
    if (rest.some((word) => weekdayOf(word) === undefined)) return undefined
    const values = numbers.map((word) => word.replace(/\D/g, ''))
    const dayText = values.find((value) => value.length <= 2)
    const yearText = values.find((value) => value !== dayText && (value.length === 4 || value.length === 2))
    if (!dayText || values.length > (yearText ? 2 : 1)) return undefined
    if (yearText) return keyOf(fullYear(yearText), month, Number(dayText))
    return nearestYear(month, Number(dayText), today)
  }

  const next = words[0] === 'next' || words[0] === 'this' ? words[0] : undefined
  const named = next ? words.slice(1) : words
  if (named.length === 1) {
    const weekday = weekdayOf(named[0])
    if (weekday !== undefined) {
      const ahead = (weekday - parseDateKey(today).getDay() + 7) % 7
      return addDays(today, ahead + (next === 'next' ? 7 : 0))
    }
  }
  return undefined
}

const fieldDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

/** A key as a date field shows it: "Tue, Nov 10, 2026"; '' for no date. */
export function formatDateValue(key: string): string {
  return isDateKey(key) ? fieldDate.format(parseDateKey(key)) : ''
}

let twelveHours: boolean | undefined

/**
 * Whether times read with AM and PM. The app has no clock preference of
 * its own, so this is the reader's locale.
 */
export function usesTwelveHourClock(): boolean {
  twelveHours ??= new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 ?? false
  return twelveHours
}

/** A real 'HH:MM' from 00:00 to 23:59. */
export function isTimeValue(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  return !!match && Number(match[1]) < 24 && Number(match[2]) < 60
}

/** 'HH:MM' as the reader's clock shows it: "9:30 AM" or "09:30"; '' for no time. */
export function formatTimeValue(value: string, twelve = usesTwelveHourClock()): string {
  if (!isTimeValue(value)) return ''
  const [hours, minutes] = value.split(':').map(Number)
  if (!twelve) return value
  return `${hours % 12 === 0 ? 12 : hours % 12}:${pad(minutes)} ${hours < 12 ? 'AM' : 'PM'}`
}

/**
 * A typed time as 'HH:MM', or undefined when it can't be read. Understood:
 * '9' (09:00), '930' (09:30), '2130', '9:30', '21:30', '9.30', '9pm',
 * '9:30 pm', '930p', '12a' (00:00), 'noon', 'midnight'. Without AM or PM
 * an hour reads on the 24-hour clock, so '9' is morning and '21' evening.
 */
export function parseTimeInput(text: string): string | undefined {
  // 'a.m.' loses its dots; the one in '9.30' is a separator.
  const between = (whole: string, index: number) =>
    /\d/.test(whole[index - 1] ?? '') && /\d/.test(whole[index + 1] ?? '')
  const input = text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\./g, (_dot: string, index: number, whole: string) => (between(whole, index) ? ':' : ''))
  if (!input) return undefined
  if (input === 'noon' || input === 'midday') return '12:00'
  if (input === 'midnight') return '00:00'
  const match = /^(\d{1,4})(?:[:h](\d{2}))?(a|am|p|pm)?$/.exec(input)
  if (!match) return undefined
  let hours: number
  let minutes: number
  if (match[2] !== undefined) {
    if (match[1].length > 2) return undefined
    hours = Number(match[1])
    minutes = Number(match[2])
  } else if (match[1].length <= 2) {
    hours = Number(match[1])
    minutes = 0
  } else {
    hours = Number(match[1].slice(0, -2))
    minutes = Number(match[1].slice(-2))
  }
  const meridiem = match[3]?.[0]
  if (meridiem) {
    if (hours < 1 || hours > 12) return undefined
    hours = (hours % 12) + (meridiem === 'p' ? 12 : 0)
  }
  if (hours > 23 || minutes > 59) return undefined
  return `${pad(hours)}:${pad(minutes)}`
}

/** Minutes since midnight of an 'HH:MM'. */
export function timeMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

/** 'HH:MM' for minutes since midnight. */
export function minutesTime(total: number): string {
  const minutes = ((Math.round(total) % 1440) + 1440) % 1440
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
}
