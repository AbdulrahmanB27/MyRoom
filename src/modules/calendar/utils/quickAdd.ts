import { addDays, isDateKey, parseDateKey } from '@/core/utils/dates'

/**
 * One line into an event: "Dentist fri 15:00", "Mum's birthday Nov 3",
 * "Flight 2026-12-20 7am", "Conference Dec 3 to Dec 5". The first run of
 * days (or else the first date) and the first time found are taken out;
 * what is left is the title. Dates are read from today ("fri" is the
 * coming Friday); no date means the fallback day — today, or the day the
 * calendar has open. A line that is all date leaves an empty title; the
 * caller decides what to call it.
 */
export interface QuickEvent {
  title: string
  date: string
  /** The last day, when the line names a run of days: "Dec 20–Jan 3". */
  endDate?: string
  /** 'HH:MM', when a time was given. */
  startTime?: string
  /**
   * What reads as a run of days but names a day there isn't ("Nov 28 - Nov 31"):
   * the caller asks again rather than file the line on the fallback day.
   */
  unreadable?: string
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?'
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?'
// A year only where one is plausible: "Nov 3 1430" is a time, not the year 1430.
const YEAR = '(?:,?\\s+((?:19|20)\\d{2}))?'

/** The ways a day is written, each with the groups readDay reads. */
const DATES = {
  iso: '(\\d{4}-\\d{2}-\\d{2})',
  relative: '(today|tonight|tomorrow|tmrw)',
  monthDay: `${MONTH}\\s+${DAY}${YEAR}`,
  dayMonth: `${DAY}\\s+${MONTH}${YEAR}`,
  // Whole words only: "friends" is not a Friday.
  weekday: '(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)',
}
type DateForm = keyof typeof DATES

/** A pattern's groups made silent, to nest it in a bigger one. */
const silent = (source: string) => source.replace(/\((?!\?)/g, '(?:')
const ANY_DATE = `(?:${Object.values(DATES).map(silent).join('|')})`
/** A day written with its month. */
const MONTH_DATE = `(?:${silent(DATES.monthDay)}|${silent(DATES.dayMonth)})`
/** A day of the month alone, as the end of "Dec 20-27" or the start of "20-27 Dec". */
const BARE_DAY = '(?:3[01]|[12]\\d|0?[1-9])(?:st|nd|rd|th)?'
const UNTIL = '(?:\\s+(?:to|until|till|through|thru)\\s+|\\s*[–—-]\\s*)'

// Every pattern starts at a space and ends before one: the line is padded with spaces on both sides.
const PATTERNS = {
  time12: /\s(?:at\s+)?(\d{1,2})(?::([0-5]\d))?\s?(am|pm)(?=\s)/i,
  time24: /\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/,
  // "Dec 3 to Dec 5", "Dec 12 - Dec 19", "Dec 20-27", "from fri to sun", "Dec 20–Jan 3" — or "20-27 Dec",
  // the first day alone taking the last one's month ("3-5" alone names no month: no run of days).
  range: new RegExp(
    `\\s(?:from\\s+)?(?:(${ANY_DATE})${UNTIL}(${ANY_DATE}|${BARE_DAY})|(${BARE_DAY})${UNTIL}(${MONTH_DATE}))(?=[\\s,])`,
    'i',
  ),
  iso: new RegExp(`\\s(?:on\\s+)?${DATES.iso}(?=\\s)`),
  relative: new RegExp(`\\s${DATES.relative}(?=\\s)`, 'i'),
  monthDay: new RegExp(`\\s(?:on\\s+)?${DATES.monthDay}(?=[\\s,])`, 'i'),
  dayMonth: new RegExp(`\\s(?:on\\s+)?${DATES.dayMonth}(?=[\\s,])`, 'i'),
  weekday: new RegExp(`\\s(?:on\\s+)?${DATES.weekday}(?=\\s)`, 'i'),
}

/** Single dates, in the order they are looked for. */
const SINGLE: DateForm[] = ['iso', 'relative', 'monthDay', 'dayMonth', 'weekday']

const WHOLE = Object.fromEntries(
  Object.entries(DATES).map(([form, source]) => [form, new RegExp(`^${source}$`, 'i')]),
) as Record<DateForm, RegExp>

const pad = (n: number) => String(n).padStart(2, '0')
const yearOf = (date: string) => Number(date.slice(0, 4))
const monthNumber = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1

/** A day as written: named outright, a month and day of no year yet, or a weekday. */
type Written = { date: string } | { month: number; day: number } | { weekday: number }

/** What one written day says, from one of DATES' groups. Undefined when it names no day (Feb 30). */
function readDay(form: DateForm, groups: string[], today: string): Written | undefined {
  switch (form) {
    case 'iso':
      return isDateKey(groups[0]) ? { date: groups[0] } : undefined
    case 'relative':
      return { date: /^(tomorrow|tmrw)$/i.test(groups[0]) ? addDays(today, 1) : today }
    case 'weekday':
      return { weekday: WEEKDAYS.indexOf(groups[0].slice(0, 3).toLowerCase()) }
    default: {
      const [day, month, year] = form === 'monthDay' ? [groups[1], groups[0], groups[2]] : groups
      const written = { month: monthNumber(month), day: Number(day) }
      if (year === undefined) return written.day >= 1 && written.day <= 31 ? written : undefined
      const date = `${year}-${pad(written.month)}-${pad(written.day)}`
      return isDateKey(date) ? { date } : undefined
    }
  }
}

/** A day written any of DATES' ways, read whole. */
function readAny(text: string, today: string): Written | undefined {
  for (const form of SINGLE) {
    const match = WHOLE[form].exec(text)
    if (match) return readDay(form, match.slice(1), today)
  }
  return undefined
}

/** That month and day on or after `from` — this year, else the next year that has it (Feb 29). */
function nextMonthDay(month: number, day: number, from: string): string | undefined {
  for (let year = yearOf(from); year < yearOf(from) + 8; year++) {
    const key = `${year}-${pad(month)}-${pad(day)}`
    if (isDateKey(key) && key >= from) return key
  }
  return undefined
}

/** The written day on or after `from`: "fri" is the next Friday, `from` included. */
function onOrAfter(written: Written, from: string): string | undefined {
  if ('date' in written) return written.date
  if ('month' in written) return nextMonthDay(written.month, written.day, from)
  return addDays(from, (written.weekday - parseDateKey(from).getDay() + 7) % 7)
}

/** A day of the month on or after `first`: in its month, else the next ("Dec 28-3" runs into January). */
function dayOnOrAfter(day: number, first: string): string | undefined {
  const same = `${first.slice(0, 8)}${pad(day)}`
  if (same >= first) return isDateKey(same) ? same : undefined
  const [year, month] = [yearOf(first), Number(first.slice(5, 7))]
  const next = month === 12 ? `${year + 1}-01-${pad(day)}` : `${year}-${pad(month + 1)}-${pad(day)}`
  return isDateKey(next) ? next : undefined
}

/**
 * A run of days from its two ends as written. The end is the first such day
 * on or after the start, so "Dec 20–Jan 3" crosses into the next year. A
 * start without a year is the first one not over yet — from last year on,
 * so a trip over New Year still under way is that one, not next year's.
 */
function readRange(startText: string, endText: string, today: string): { date: string; endDate: string } | undefined {
  const dayAlone = (text: string) => /^(\d{1,2})(?:st|nd|rd|th)?$/i.exec(text)?.[1]
  const bare = dayAlone(endText)
  const end = bare === undefined ? readAny(endText, today) : undefined
  let start = readAny(startText, today)
  const bareStart = dayAlone(startText)
  if (bareStart !== undefined && end && !('weekday' in end)) {
    // "20-27 Dec": the end's month — the one before when the first day is later ("28-3 Jan").
    const [month, day] = 'date' in end ? end.date.slice(5).split('-').map(Number) : [end.month, end.day]
    start = { month: Number(bareStart) <= day ? month : ((month + 10) % 12) + 1, day: Number(bareStart) }
  }
  if (!start || (!end && bare === undefined)) return undefined
  const endFrom = (first: string) => (end ? onOrAfter(end, first) : dayOnOrAfter(Number(bare), first))
  const span = (date: string, endDate: string | undefined) =>
    endDate !== undefined && endDate >= date ? { date, endDate } : undefined

  if (!('month' in start)) {
    // Named outright, or a weekday: always a day.
    const date = onOrAfter(start, today) ?? today
    return span(date, endFrom(date))
  }
  if (end && 'date' in end) {
    // The end named outright: the start is the last such day before it.
    for (const year of [yearOf(end.date), yearOf(end.date) - 1]) {
      const date = `${year}-${pad(start.month)}-${pad(start.day)}`
      if (isDateKey(date) && date <= end.date) return { date, endDate: end.date }
    }
    return undefined
  }
  for (let year = yearOf(today) - 1; year < yearOf(today) + 8; year++) {
    const date = `${year}-${pad(start.month)}-${pad(start.day)}`
    if (!isDateKey(date)) continue
    const endDate = endFrom(date)
    if (endDate !== undefined && endDate >= today) return span(date, endDate)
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

  // A run of days first: its start alone would read as a one-day event.
  let unreadable: string | undefined
  const range = take(PATTERNS.range, ([written, start, end, bareStart, monthEnd]) => {
    const read = readRange(start ?? bareStart, end ?? monthEnd, today)
    if (!read) unreadable = written.trim()
    return read
  })

  let date = range?.date
  for (const form of SINGLE) {
    if (date !== undefined || unreadable) break
    date = take(PATTERNS[form], (match) => {
      const written = readDay(form, match.slice(1), today)
      return written && onOrAfter(written, today)
    })
  }

  const title = rest
    .replace(/\s+/g, ' ')
    .trim()
    // What joined the words to the date: "Dentist - fri", "Party, Nov 3".
    .replace(/^[\s,–—-]+|[\s,–—-]+$/g, '')
  return {
    title,
    date: date ?? fallback,
    ...(range && range.endDate > range.date ? { endDate: range.endDate } : {}),
    ...(startTime ? { startTime } : {}),
    ...(unreadable ? { unreadable } : {}),
  }
}
