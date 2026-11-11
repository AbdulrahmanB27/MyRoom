import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { CalendarEvent } from './schema'
import { countdownFigure, countdownFor, countdownLabel } from './utils/countdown'
import { durationLabel, progressLabel, repeatLabel, timeSpanLabel } from './utils/format'
import {
  hasAnyOccurrence,
  hasOtherOccurrence,
  lastHeldStartOf,
  lastStartOf,
  nextOccurrence,
  occurrencesOf,
  repeatRuleOf,
  startsOn,
} from './utils/occurrences'
import { hasEnded, isLong, progressOf } from './utils/progress'

// A Tuesday: the 2nd Tuesday of November 2026.
const TODAY = '2026-11-10'

let ids = 0
function event(fields: Partial<CalendarEvent> & Pick<CalendarEvent, 'date'>): CalendarEvent {
  ids++
  return {
    id: `r${ids}`,
    userId: 'local',
    createdAt: '',
    updatedAt: '',
    archived: false,
    title: `Event ${ids}`,
    allDay: true,
    notes: '',
    color: '#a3476f',
    repeat: 'none',
    countdown: false,
    ...fields,
  }
}

const starts = (item: CalendarEvent, from: string, to: string) =>
  occurrencesOf(item, from, to).map((occurrence) => occurrence.date)

const TUE = 2
const THU = 4
const SAT = 6
const SUN = 0

describe('weekly', () => {
  it('comes on several weekdays, from the first date on', () => {
    const gym = event({ date: TODAY, repeat: 'weekly', repeatDays: [TUE, THU] })
    expect(starts(gym, '2026-11-01', '2026-11-30')).toEqual([
      '2026-11-10',
      '2026-11-12',
      '2026-11-17',
      '2026-11-19',
      '2026-11-24',
      '2026-11-26',
    ])
    // Starting on a Monday, the first is the Tuesday after: never a day not ticked.
    const fromMonday = event({ date: '2026-11-09', repeat: 'weekly', repeatDays: [THU, TUE] })
    expect(starts(fromMonday, '2026-11-01', '2026-11-14')).toEqual(['2026-11-10', '2026-11-12'])
  })

  it("alone, 'weekly' is every week on the first date's weekday, as it always was", () => {
    const swim = event({ date: '2020-01-03', repeat: 'weekly' })
    expect(starts(swim, '2026-10-10', '2026-10-31')).toEqual(['2026-10-16', '2026-10-23', '2026-10-30'])
    expect(repeatRuleOf(swim).days).toEqual([5])
    // Days that make no sense read as none given.
    expect(repeatRuleOf(event({ date: TODAY, repeat: 'weekly', repeatDays: [9, -1] })).days).toEqual([TUE])
  })

  it('every 2 weeks: whole weeks skipped, the weekdays kept together', () => {
    const club = event({ date: TODAY, repeat: 'weekly', repeatDays: [TUE, THU], repeatEvery: 2 })
    expect(starts(club, TODAY, '2026-12-13')).toEqual(['2026-11-10', '2026-11-12', '2026-11-24', '2026-11-26', '2026-12-08', '2026-12-10'])
    // Found from far on without walking from the first.
    expect(starts(club, '2030-01-01', '2030-01-14')).toEqual(['2030-01-01', '2030-01-03'])
  })

  it('every other weekend is a weekend: weeks run Monday to Sunday, whatever the week-start setting', () => {
    // Sat Nov 14: the Saturday and the Sunday after are one week, kept together.
    const weekend = event({ date: '2026-11-14', repeat: 'weekly', repeatDays: [SAT, SUN], repeatEvery: 2 })
    expect(starts(weekend, '2026-11-01', '2026-12-06')).toEqual(['2026-11-14', '2026-11-15', '2026-11-28', '2026-11-29'])
    // From the Sunday: that week's Saturday is before it, so the first pair is the Sunday alone.
    const fromSunday = event({ date: '2026-11-15', repeat: 'weekly', repeatDays: [SAT, SUN], repeatEvery: 2 })
    expect(starts(fromSunday, '2026-11-01', '2026-12-06')).toEqual(['2026-11-15', '2026-11-28', '2026-11-29'])
  })
})

describe('daily', () => {
  it('every day, or every few, across a clock change and a year end', () => {
    const pills = event({ date: '2026-12-30', repeat: 'daily' })
    expect(starts(pills, '2026-12-29', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
    const water = event({ date: TODAY, repeat: 'daily', repeatEvery: 3 })
    expect(starts(water, '2026-11-15', '2026-11-22')).toEqual(['2026-11-16', '2026-11-19', '2026-11-22'])
  })
})

describe('monthly', () => {
  it('on the nth weekday: the 2nd Tuesday stays the 2nd Tuesday', () => {
    const book = event({ date: TODAY, repeat: 'monthly', repeatMonthly: 'nth' })
    expect(starts(book, TODAY, '2027-03-31')).toEqual(['2026-11-10', '2026-12-08', '2027-01-12', '2027-02-09', '2027-03-09'])
  })

  it('on the last weekday: the last Friday, whether the month has four or five', () => {
    const review = event({ date: '2026-11-27', repeat: 'monthly', repeatMonthly: 'last' })
    expect(starts(review, '2026-11-01', '2027-05-31')).toEqual([
      '2026-11-27',
      '2026-12-25',
      '2027-01-29',
      '2027-02-26',
      '2027-03-26',
      '2027-04-30',
      '2027-05-28',
    ])
    // A 5th Friday isn't in every month, so 'nth' from one reads as the last.
    const fifth = event({ date: '2026-10-30', repeat: 'monthly', repeatMonthly: 'nth' })
    expect(repeatRuleOf(fifth).monthly).toBe('last')
    expect(starts(fifth, '2026-11-01', '2026-12-31')).toEqual(['2026-11-27', '2026-12-25'])
  })

  it('month-end days every other month, and Feb 29 in other years', () => {
    const rent = event({ date: '2026-01-31', repeat: 'monthly', repeatEvery: 2 })
    expect(starts(rent, '2026-01-01', '2026-12-31')).toEqual([
      '2026-01-31',
      '2026-03-31',
      '2026-05-31',
      '2026-07-31',
      '2026-09-30',
      '2026-11-30',
    ])
    const leap = event({ date: '2024-02-29', repeat: 'monthly' })
    expect(starts(leap, '2025-01-01', '2025-03-31')).toEqual(['2025-01-29', '2025-02-28', '2025-03-29'])
    expect(starts(leap, '2028-02-01', '2028-02-29')).toEqual(['2028-02-29'])
  })
})

describe('yearly', () => {
  it('every year or every few, Feb 29 on Feb 28 in other years', () => {
    const leapling = event({ date: '2024-02-29', repeat: 'yearly' })
    expect(starts(leapling, '2025-01-01', '2028-12-31')).toEqual(['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29'])
    const games = event({ date: '2024-07-26', repeat: 'yearly', repeatEvery: 4 })
    expect(starts(games, '2025-01-01', '2032-12-31')).toEqual(['2028-07-26', '2032-07-26'])
    expect(nextOccurrence(games, TODAY)?.date).toBe('2028-07-26')
  })
})

describe('how a series ends', () => {
  it('until a day: the last start on or before it', () => {
    const term = event({ date: TODAY, repeat: 'weekly', repeatDays: [TUE, THU], repeatUntil: '2026-12-08' })
    expect(starts(term, '2026-12-01', '2026-12-31')).toEqual(['2026-12-01', '2026-12-03', '2026-12-08'])
    expect(lastStartOf(term)).toBe('2026-12-08')
  })

  it('after a number of times, deleted ones counted', () => {
    const course = event({ date: TODAY, repeat: 'weekly', repeatDays: [TUE, THU], repeatCount: 5 })
    expect(starts(course, TODAY, '2027-01-31')).toEqual(['2026-11-10', '2026-11-12', '2026-11-17', '2026-11-19', '2026-11-24'])
    expect(lastStartOf(course)).toBe('2026-11-24')
    const skipped = { ...course, skipDates: ['2026-11-12'] }
    expect(starts(skipped, TODAY, '2027-01-31')).toEqual(['2026-11-10', '2026-11-17', '2026-11-19', '2026-11-24'])
    // Once it has run its course, a countdown to it has passed: two days after its last.
    const done = countdownFor(course, '2026-11-26')
    expect([done.passed, done.date, done.days]).toEqual([true, '2026-11-24', -2])
    expect(nextOccurrence(course, '2026-11-25')).toBeUndefined()
  })

  it('deleting one occurrence skips just that day; the next real one is counted to', () => {
    const standup = event({ date: TODAY, repeat: 'daily', skipDates: ['2026-11-10', '2026-11-11'] })
    expect(starts(standup, TODAY, '2026-11-13')).toEqual(['2026-11-12', '2026-11-13'])
    expect(nextOccurrence(standup, TODAY)?.date).toBe('2026-11-12')
    expect(countdownFor(standup, TODAY).days).toBe(2)
  })

  it('a countdown to a series that is over counts from its last day still held, never a deleted one', () => {
    const twice = event({ date: TODAY, repeat: 'weekly', repeatCount: 2, skipDates: ['2026-11-17'] })
    expect(lastStartOf(twice)).toBe('2026-11-17')
    expect(lastHeldStartOf(twice)).toBe(TODAY)
    const over = countdownFor(twice, '2026-11-20')
    expect([over.passed, over.date, over.days]).toEqual([true, TODAY, -10])
    // Every time deleted: nothing ever happened, so no day to count from — never 'Passed -7 days ago'.
    const none = event({ date: '2026-11-17', repeat: 'weekly', repeatCount: 1, skipDates: ['2026-11-17'] })
    expect(hasAnyOccurrence(none)).toBe(false)
    const never = countdownFor(none, TODAY)
    expect([never.passed, never.days, countdownLabel(never)]).toEqual([true, 0, 'Over'])
    expect(countdownFigure(never)).toEqual({ figure: 'Over', caption: '' })
  })

  it('knows which days still hold an occurrence: none deleted, none past the end', () => {
    const course = event({ date: TODAY, repeat: 'weekly', repeatCount: 3, skipDates: ['2026-11-17'] })
    expect(startsOn(course, TODAY)).toBe(true)
    expect(startsOn(course, '2026-11-17')).toBe(false)
    expect(startsOn(course, '2026-11-24')).toBe(true)
    expect(startsOn(course, '2026-12-01')).toBe(false)
    expect(startsOn(course, '2026-11-11')).toBe(false)
  })

  it('knows when deleting "this one" would leave nothing', () => {
    const twice = event({ date: TODAY, repeat: 'weekly', repeatCount: 2 })
    expect(hasOtherOccurrence(twice, TODAY)).toBe(true)
    expect(hasOtherOccurrence({ ...twice, skipDates: ['2026-11-17'] }, TODAY)).toBe(false)
    expect(hasOtherOccurrence(event({ date: TODAY, repeat: 'weekly' }), TODAY)).toBe(true)
  })
})

describe('long events that repeat', () => {
  it('a three-day stay every two weeks: under way, it shows from its first day', () => {
    const custody = event({ date: '2026-11-06', endDate: '2026-11-08', repeat: 'weekly', repeatEvery: 2 })
    expect(occurrencesOf(custody, '2026-11-07', '2026-11-30')).toMatchObject([
      { date: '2026-11-06', endDate: '2026-11-08' },
      { date: '2026-11-20', endDate: '2026-11-22' },
    ])
    expect(nextOccurrence(custody, '2026-11-08')).toMatchObject({ date: '2026-11-06', endDate: '2026-11-08' })
    expect(nextOccurrence(custody, '2026-11-09')?.date).toBe('2026-11-20')
  })

  it('a ten-day festival every year, across a year end', () => {
    const lights = event({ date: '2025-12-28', endDate: '2026-01-06', repeat: 'yearly' })
    expect(occurrencesOf(lights, '2027-01-01', '2027-01-31')).toMatchObject([{ date: '2026-12-28', endDate: '2027-01-06' }])
  })
})

describe('across clock changes in New York', () => {
  const original = process.env.TZ
  beforeEach(() => {
    process.env.TZ = 'America/New_York'
  })
  afterEach(() => {
    if (original === undefined) delete process.env.TZ
    else process.env.TZ = original
  })

  it('keeps every weekday and every day through both changes', () => {
    // Clocks go forward on Sun Mar 8, 2026 and back on Sun Nov 1, 2026.
    const sunday = event({ date: '2026-02-22', repeat: 'weekly' })
    expect(starts(sunday, '2026-03-01', '2026-03-15')).toEqual(['2026-03-01', '2026-03-08', '2026-03-15'])
    const daily = event({ date: '2026-10-30', repeat: 'daily' })
    expect(starts(daily, '2026-10-31', '2026-11-02')).toEqual(['2026-10-31', '2026-11-01', '2026-11-02'])
    const monthly = event({ date: '2026-01-08', repeat: 'monthly', repeatMonthly: 'nth' })
    expect(starts(monthly, '2026-03-01', '2026-03-31')).toEqual(['2026-03-12'])
    expect(starts(monthly, '2026-11-01', '2026-11-30')).toEqual(['2026-11-12'])
  })

  it("measures a timed stay by the clock: the hour the clocks give back counts once", () => {
    // Sat Oct 31 noon to Mon Nov 2 noon: 49 hours, the night of Nov 1 being 25.
    const stay = event({ date: '2026-10-31', endDate: '2026-11-02', allDay: false, startTime: '12:00', endTime: '12:00' })
    const occurrence = occurrencesOf(stay, '2026-10-31', '2026-10-31')[0]
    const progress = progressOf(occurrence, new Date(2026, 10, 1, 12, 0))
    expect(progress?.share).toBeCloseTo(25 / 49, 5)
    expect([progress?.day, progress?.days, progress?.daysLeft]).toEqual([2, 3, 1])
  })
})

describe('long or not', () => {
  const at = (fields: Partial<CalendarEvent>) => {
    const item = event({ date: TODAY, ...fields })
    return { event: item, date: TODAY, endDate: item.endDate ?? TODAY }
  }

  it('a timed event over midnight shorter than a day is not long: it reads by the clock', () => {
    const flight = at({ endDate: '2026-11-11', allDay: false, startTime: '23:00', endTime: '06:00' })
    expect(isLong(flight)).toBe(false)
    expect(progressOf(flight, new Date(2026, 10, 10, 23, 30))).toBeUndefined()
    expect(timeSpanLabel('23:00', '06:00', 1)).toBe('7 h')
    expect(timeSpanLabel('22:00', '02:00', 1)).toBe('4 h')
    // A day or more is long: 9:00 to 9:00 the next day, or a timed one with no end time.
    expect(isLong(at({ endDate: '2026-11-11', allDay: false, startTime: '09:00', endTime: '09:00' }))).toBe(true)
    expect(isLong(at({ endDate: '2026-11-11', allDay: false, startTime: '23:00' }))).toBe(true)
    expect(isLong(at({ endDate: '2026-11-11' }))).toBe(true)
    expect(isLong(at({}))).toBe(false)
  })

  it('knows when an occurrence is over: a timed one past its end, or its start without one', () => {
    const standup = at({ allDay: false, startTime: '09:00', endTime: '09:15' })
    expect(hasEnded(standup, new Date(2026, 10, 10, 9, 10))).toBe(false)
    expect(hasEnded(standup, new Date(2026, 10, 10, 15))).toBe(true)
    const call = at({ allDay: false, startTime: '14:00' })
    expect(hasEnded(call, new Date(2026, 10, 10, 13, 59))).toBe(false)
    expect(hasEnded(call, new Date(2026, 10, 10, 14, 1))).toBe(true)
    const day = at({})
    expect(hasEnded(day, new Date(2026, 10, 10, 23, 59))).toBe(false)
    expect(hasEnded(day, new Date(2026, 10, 11, 0, 0))).toBe(true)
  })
})

describe('progress', () => {
  const trip = event({ date: '2026-10-30', endDate: '2026-12-08', title: 'Sabbatical' })
  const [occurrence] = occurrencesOf(trip, TODAY, TODAY)

  it('by days for an all-day event: day 12 of 40, 28 days left', () => {
    const progress = progressOf(occurrence, new Date(2026, 9, 30 + 11, 9))
    expect(progress).toMatchObject({ day: 12, days: 40, daysLeft: 28 })
    expect(progress?.share).toBeCloseTo(12 / 40)
    expect(progressLabel(progress!, occurrence)).toBe('Day 12 of 40 · 28 days left')
    const last = progressOf(occurrence, new Date(2026, 11, 8, 23))
    expect(progressLabel(last!, occurrence)).toBe('Day 40 of 40 · last day')
  })

  it('none before it starts, after it ends, or for one day', () => {
    expect(progressOf(occurrence, new Date(2026, 9, 29, 23, 59))).toBeUndefined()
    expect(progressOf(occurrence, new Date(2026, 11, 9, 0, 0))).toBeUndefined()
    const [day] = occurrencesOf(event({ date: TODAY }), TODAY, TODAY)
    expect(progressOf(day, new Date(2026, 10, 10, 12))).toBeUndefined()
  })

  it('by the clock for a timed one, from its start time to its end time', () => {
    const conference = event({ date: TODAY, endDate: '2026-11-12', allDay: false, startTime: '09:00', endTime: '17:00' })
    const [days] = occurrencesOf(conference, TODAY, TODAY)
    expect(progressOf(days, new Date(2026, 10, 10, 8, 59))).toBeUndefined()
    // 9:00 Tue to 17:00 Thu is 56 hours; Wed 13:00 is 28 in.
    expect(progressOf(days, new Date(2026, 10, 11, 13))?.share).toBeCloseTo(0.5)
    const lastDay = progressOf(days, new Date(2026, 10, 12, 10))
    expect(progressLabel(lastDay!, days)).toMatch(/^Day 3 of 3 · ends 5:00/)
    expect(progressOf(days, new Date(2026, 10, 12, 17))).toBeUndefined()
  })
})

describe('words', () => {
  it('sum a repeat rule up in one line', () => {
    const at = { today: TODAY }
    expect(repeatLabel(event({ date: TODAY, repeat: 'weekly', repeatDays: [TUE, THU], repeatUntil: '2026-12-18' }), at)).toBe(
      'Every Tue and Thu until Dec 18',
    )
    expect(repeatLabel(event({ date: TODAY, repeat: 'weekly' }), at)).toBe('Every Tuesday')
    expect(repeatLabel(event({ date: TODAY, repeat: 'weekly', repeatEvery: 2 }), at)).toBe('Every other Tuesday')
    expect(repeatLabel(event({ date: TODAY, repeat: 'weekly', repeatDays: [1, 3, 5], repeatEvery: 3 }), at)).toBe(
      'Every 3 weeks on Mon, Wed and Fri',
    )
    expect(repeatLabel(event({ date: TODAY, repeat: 'weekly', repeatDays: [1, 2, 3, 4, 5] }), at)).toBe('Every weekday')
    // The days in the order the reader's week runs.
    expect(repeatLabel(event({ date: TODAY, repeat: 'weekly', repeatDays: [SUN, SAT] }), { ...at, weekStartsOn: 'sunday' })).toBe(
      'Every Sun and Sat',
    )
    expect(repeatLabel(event({ date: TODAY, repeat: 'daily', repeatEvery: 3 }), at)).toBe('Every 3 days')
    expect(repeatLabel(event({ date: TODAY, repeat: 'monthly', repeatMonthly: 'nth' }), at)).toBe('Every month on the 2nd Tuesday')
    expect(repeatLabel(event({ date: '2026-11-27', repeat: 'monthly', repeatMonthly: 'last', repeatCount: 10 }), at)).toBe(
      'Every month on the last Friday, 10 times',
    )
    expect(repeatLabel(event({ date: '2026-01-31', repeat: 'monthly', repeatEvery: 3, repeatUntil: '2027-06-30' }), at)).toBe(
      'Every 3 months on the 31st until Jun 30, 2027 — the last day in shorter months',
    )
    expect(repeatLabel(event({ date: '1990-11-03', repeat: 'yearly' }), at)).toBe('Every year on November 3')
  })

  it('say how long a run of days is', () => {
    expect(durationLabel(TODAY, TODAY)).toBe('1 day')
    expect(durationLabel(TODAY, '2026-11-12')).toBe('3 days')
    expect(durationLabel(TODAY, '2026-11-30')).toBe('3 weeks')
    expect(durationLabel(TODAY, '2026-12-02')).toBe('3 weeks, 2 days')
    expect(durationLabel(TODAY, '2026-12-09')).toBe('1 month')
    expect(durationLabel(TODAY, '2027-02-09')).toBe('3 months')
    expect(durationLabel(TODAY, '2027-11-09')).toBe('1 year')
    expect(durationLabel(TODAY, '2027-03-01')).toBe('About 4 months')
    expect(timeSpanLabel('09:00', '10:30')).toBe('1 h 30 min')
    expect(timeSpanLabel('09:00', '09:45')).toBe('45 min')
    expect(timeSpanLabel('09:00', '09:00')).toBeUndefined()
  })
})
