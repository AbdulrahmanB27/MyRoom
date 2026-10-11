import { addDays, isDateKey, parseDateKey } from '@/core/utils/dates'

/**
 * One line into an event: "Dentist fri 15:00", "Mum's birthday Nov 3",
 * "Flight 2026-12-20 7am". The first date and the first time found are
 * taken out; what is left is the title. Dates are read from today ("fri"
 * is the coming Friday); no date means the fallback day — today, or the
 * day the calendar has open. A line that is all date leaves an empty
 * title; the caller decides what to call it.
 */
export interface QuickEvent {
  title: string
  date: string
  /** 'HH:MM', when a time was given. */
  startTime?: string
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?'
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?'
// A year only where one is plausible: "Nov 3 1430" is a time, not the year 1430.
const YEAR = '(?:,?\\s+((?:19|20)\\d{2}))?'
// Every pattern starts at a space and ends before one: the line is padded with spaces on both sides.
const PATTERNS = {
  time12: /\s(?:at\s+)?(\d{1,2})(?::([0-5]\d))?\s?(am|pm)(?=\s)/i,
  time24: /\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/,
  iso: /\s(?:on\s+)?(\d{4}-\d{2}-\d{2})(?=\s)/,
  relative: /\s(today|tonight|tomorrow|tmrw)(?=\s)/i,
  monthDay: new RegExp(`\\s(?:on\\s+)?${MONTH}\\s+${DAY}${YEAR}(?=[\\s,])`, 'i'),
  dayMonth: new RegExp(`\\s(?:on\\s+)?${DAY}\\s+${MONTH}${YEAR}(?=[\\s,])`, 'i'),
  // Whole words only: "friends" is not a Friday.
  weekday:
    /\s(?:on\s+)?(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)(?=\s)/i,
}

const pad = (n: number) => String(n).padStart(2, '0')

/** That month and day on or after today — this year, else the next year that has it (Feb 29). */
function nextMonthDay(month: number, day: number, today: string, year?: number): string | undefined {
  if (year !== undefined) {
    const key = `${year}-${pad(month)}-${pad(day)}`
    return isDateKey(key) ? key : undefined
  }
  const thisYear = Number(today.slice(0, 4))
  for (let candidate = thisYear; candidate < thisYear + 8; candidate++) {
    const key = `${candidate}-${pad(month)}-${pad(day)}`
    if (isDateKey(key) && key >= today) return key
  }
  return undefined
}

export function parseQuickEvent(text: string, today: string, fallback = today): QuickEvent {
  let rest = ` ${text.replace(/\s+/g, ' ').trim()} `
  /** Take the first match of a pattern out of the line, if `read` accepts it. */
  function take<T>(pattern: RegExp, read: (match: RegExpExecArray) => T | undefined): T | undefined {
    const match = pattern.exec(rest)
    if (!match) return undefined
    const value = read(match)
    if (value !== undefined) rest = rest.slice(0, match.index) + rest.slice(match.index + match[0].length)
    return value
  }

  const startTime =
    take(PATTERNS.time12, ([, hours, minutes = '00', half]) => {
      const h = Number(hours)
      if (h < 1 || h > 12) return undefined
      return `${pad((h % 12) + (half.toLowerCase() === 'pm' ? 12 : 0))}:${minutes}`
    }) ?? take(PATTERNS.time24, ([, hours, minutes]) => `${pad(Number(hours))}:${minutes}`)

  const monthNumber = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1
  const date =
    take(PATTERNS.iso, ([, key]) => (isDateKey(key) ? key : undefined)) ??
    take(PATTERNS.relative, ([, word]) => (/^(tomorrow|tmrw)$/i.test(word) ? addDays(today, 1) : today)) ??
    take(PATTERNS.monthDay, ([, month, day, year]) =>
      nextMonthDay(monthNumber(month), Number(day), today, year ? Number(year) : undefined),
    ) ??
    take(PATTERNS.dayMonth, ([, day, month, year]) =>
      nextMonthDay(monthNumber(month), Number(day), today, year ? Number(year) : undefined),
    ) ??
    take(PATTERNS.weekday, ([, name]) => {
      // The next one, today included: "dinner fri" said on a Friday is tonight.
      const ahead = (WEEKDAYS.indexOf(name.slice(0, 3).toLowerCase()) - parseDateKey(today).getDay() + 7) % 7
      return addDays(today, ahead)
    })

  const title = rest
    .replace(/\s+/g, ' ')
    .trim()
    // What joined the words to the date: "Dentist - fri", "Party, Nov 3".
    .replace(/^[\s,–—-]+|[\s,–—-]+$/g, '')
  return { title, date: date ?? fallback, ...(startTime ? { startTime } : {}) }
}
