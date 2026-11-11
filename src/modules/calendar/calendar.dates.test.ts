import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { CalendarEvent } from './schema'
import { compareCountdowns, countdownFigure, countdownFor, countdownLabel, featuredCountdown } from './utils/countdown'
import { repeatLabel } from './utils/format'
import {
  agendaDays,
  monthGridDays,
  monthsAfter,
  nextOccurrence,
  occurrencesByDay,
  occurrencesInRange,
  occurrencesOf,
  shiftMonth,
  weekLines,
  type MonthLine,
} from './utils/occurrences'
import { parseQuickEvent } from './utils/quickAdd'

// A Saturday.
const TODAY = '2026-10-10'

let ids = 0
function event(fields: Partial<CalendarEvent> & Pick<CalendarEvent, 'date'>): CalendarEvent {
  ids++
  return {
    id: `e${ids}`,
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

const starts = (list: { date: string }[]) => list.map((occurrence) => occurrence.date)

describe('occurrences', () => {
  it('a one-off shows when it overlaps the range, multi-day ones included', () => {
    const party = event({ date: '2026-10-17' })
    expect(starts(occurrencesOf(party, '2026-10-01', '2026-10-31'))).toEqual(['2026-10-17'])
    expect(occurrencesOf(party, '2026-11-01', '2026-11-30')).toEqual([])
    const trip = event({ date: '2026-09-29', endDate: '2026-10-02' })
    expect(occurrencesOf(trip, '2026-10-01', '2026-10-31')).toMatchObject([
      { date: '2026-09-29', endDate: '2026-10-02' },
    ])
    expect(occurrencesOf(trip, '2026-10-03', '2026-10-31')).toEqual([])
  })

  it('weekly: every seven days from the first, never before it', () => {
    // A Friday in 2020: still Fridays six years on, found without walking from 2020.
    const swim = event({ date: '2020-01-03', repeat: 'weekly' })
    expect(starts(occurrencesOf(swim, '2026-10-10', '2026-10-31'))).toEqual(['2026-10-16', '2026-10-23', '2026-10-30'])
    const club = event({ date: '2026-11-06', repeat: 'weekly' })
    expect(occurrencesOf(club, '2026-10-01', '2026-10-31')).toEqual([])
    expect(starts(occurrencesOf(club, '2026-10-01', '2026-11-13'))).toEqual(['2026-11-06', '2026-11-13'])
  })

  it('monthly: a 31st lands on the last day of shorter months, and comes back after them', () => {
    const rent = event({ date: '2026-01-31', repeat: 'monthly' })
    expect(starts(occurrencesOf(rent, '2026-01-01', '2026-06-30'))).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
      '2026-06-30',
    ])
    const yearEnd = event({ date: '2027-12-31', repeat: 'monthly' })
    expect(starts(occurrencesOf(yearEnd, '2028-02-01', '2028-02-29'))).toEqual(['2028-02-29'])
    expect(monthsAfter('2026-12-15', 1)).toBe('2027-01-15')
    expect(monthsAfter('2026-03-31', -1)).toBe('2026-02-28')
  })

  it('yearly: Feb 29 falls on Feb 28 in other years', () => {
    const leapling = event({ date: '2024-02-29', repeat: 'yearly' })
    expect(starts(occurrencesOf(leapling, '2025-01-01', '2028-12-31'))).toEqual([
      '2025-02-28',
      '2026-02-28',
      '2027-02-28',
      '2028-02-29',
    ])
    const birthday = event({ date: '1990-11-03', repeat: 'yearly' })
    expect(starts(occurrencesOf(birthday, TODAY, '2027-10-09'))).toEqual(['2026-11-03'])
  })

  it('a repeating multi-day event shows while under way', () => {
    const weekend = event({ date: '2026-10-09', endDate: '2026-10-11', repeat: 'weekly' })
    expect(occurrencesOf(weekend, TODAY, TODAY)).toMatchObject([{ date: '2026-10-09', endDate: '2026-10-11' }])
    expect(starts(occurrencesOf(weekend, '2026-10-12', '2026-10-18'))).toEqual(['2026-10-16'])
  })

  it('reads an unknown repeat rule as none', () => {
    const odd = event({ date: '2026-10-01', repeat: 'hourly' as CalendarEvent['repeat'] })
    expect(starts(occurrencesOf(odd, '2026-10-01', '2026-12-31'))).toEqual(['2026-10-01'])
  })

  it('orders a range by day, all-day first, then by time', () => {
    const late = event({ date: '2026-10-12', allDay: false, startTime: '18:00', title: 'Late' })
    const early = event({ date: '2026-10-12', allDay: false, startTime: '09:30', title: 'Early' })
    const allDay = event({ date: '2026-10-12', title: 'All day' })
    const before = event({ date: '2026-10-11', allDay: false, startTime: '23:00', title: 'Before' })
    const titles = occurrencesInRange([late, early, allDay, before], TODAY, '2026-10-31').map((o) => o.event.title)
    expect(titles).toEqual(['Before', 'All day', 'Early', 'Late'])
  })

  it('the next occurrence: under way, or the next to start, however far', () => {
    expect(nextOccurrence(event({ date: '1990-03-15', repeat: 'yearly' }), TODAY)?.date).toBe('2027-03-15')
    expect(nextOccurrence(event({ date: '2030-05-01', repeat: 'yearly' }), TODAY)?.date).toBe('2030-05-01')
    expect(nextOccurrence(event({ date: '2029-01-01' }), TODAY)?.date).toBe('2029-01-01')
    expect(nextOccurrence(event({ date: '2026-10-09', endDate: '2026-10-12' }), TODAY)?.date).toBe('2026-10-09')
    expect(nextOccurrence(event({ date: '2026-10-09' }), TODAY)).toBeUndefined()
  })
})

describe('month grid', () => {
  it('whole weeks from the week of the 1st, starting on the chosen day', () => {
    // October 2026 starts on a Thursday and ends on a Saturday.
    const monday = monthGridDays('2026-10', 'monday')
    expect([monday[0], monday.at(-1), monday.length]).toEqual(['2026-09-28', '2026-11-01', 35])
    const sunday = monthGridDays('2026-10', 'sunday')
    expect([sunday[0], sunday.at(-1), sunday.length]).toEqual(['2026-09-27', '2026-10-31', 35])
    // February 2026 starts on a Sunday: four rows exactly when weeks start on Sunday.
    expect(monthGridDays('2026-02', 'sunday')).toHaveLength(28)
    expect(monthGridDays('2026-02', 'monday')).toHaveLength(35)
  })

  it('steps across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })

  it('puts a multi-day event on every day it covers, clipped to the grid, earlier starts first', () => {
    const trip = event({ date: '2026-09-26', endDate: '2026-09-29', title: 'Trip' })
    const lunch = event({ date: '2026-09-28', allDay: false, startTime: '12:00', title: 'Lunch' })
    const [from, to] = ['2026-09-28', '2026-11-01']
    const byDay = occurrencesByDay(occurrencesInRange([trip, lunch], from, to), from, to)
    expect([...byDay.keys()]).toEqual(['2026-09-28', '2026-09-29'])
    expect(byDay.get('2026-09-28')?.map((o) => o.event.title)).toEqual(['Trip', 'Lunch'])
  })

  describe('lines of a week row', () => {
    // Mon Oct 12 – Sun Oct 18, 2026.
    const week = monthGridDays('2026-10', 'monday').slice(14, 21)
    // A band as 'Title×days', the line under it as 'Title~', a chip as its title, a gap as '·'.
    const name = (line: MonthLine) =>
      line === null
        ? '·'
        : line.occurrence.event.title + (line.kind === 'band' ? `×${line.days}` : line.kind === 'under' ? '~' : '')
    const draw = (events: CalendarEvent[]) => {
      const byDay = occurrencesByDay(occurrencesInRange(events, week[0], week[6]), week[0], week[6])
      return weekLines(week, byDay).lines.map((lines) => lines.map(name))
    }

    it('keeps a multi-day event on one line all week, drawn once', () => {
      const a = event({ date: '2026-10-12', endDate: '2026-10-13', title: 'A' })
      const c = event({ date: '2026-10-13', endDate: '2026-10-15', title: 'C' })
      const b = event({ date: '2026-10-14', endDate: '2026-10-16', title: 'B' })
      // C can't share A's line on Tuesday, so it takes the second line — and keeps it Wednesday and Thursday.
      expect(draw([a, b, c])).toEqual([['A×2'], ['A~', 'C×3'], ['B×3', 'C~'], ['B~', 'C~'], ['B~'], [], []])
    })

    it('fills the gaps a band leaves with one-day events, all day before timed', () => {
      const trip = event({ date: '2026-10-13', endDate: '2026-10-14', title: 'Trip' })
      const gym = event({ date: '2026-10-14', allDay: false, startTime: '07:00', title: 'Gym' })
      const birthday = event({ date: '2026-10-14', title: 'Birthday' })
      const long = event({ date: '2026-10-12', endDate: '2026-10-14', title: 'Long' })
      expect(draw([trip, gym, birthday, long]).slice(0, 3)).toEqual([
        ['Long×3'],
        ['Long~', 'Trip×2'],
        ['Long~', 'Trip~', 'Birthday', 'Gym'],
      ])
      // A gap left above a band is filled before a new line is opened.
      const late = event({ date: '2026-10-15', endDate: '2026-10-16', title: 'Late' })
      const early = event({ date: '2026-10-12', endDate: '2026-10-15', title: 'Early' })
      const lunch = event({ date: '2026-10-16', allDay: false, startTime: '12:00', title: 'Lunch' })
      expect(draw([late, early, lunch]).slice(3, 5)).toEqual([['Early~', 'Late×2'], ['Lunch', 'Late~']])
    })

    it('says when a band runs on past the row', () => {
      const trip = event({ date: '2026-10-08', endDate: '2026-10-20', title: 'Trip' })
      const byDay = occurrencesByDay(occurrencesInRange([trip], week[0], week[6]), week[0], week[6])
      const [line] = weekLines(week, byDay, { firstRow: true }).lines[0]
      expect(line).toMatchObject({ kind: 'band', days: 7, continuesBefore: true, continuesAfter: true })
    })

    it('titles a long event where it starts and on the first row, a thin stripe after', () => {
      const course = event({ date: '2026-09-07', endDate: '2026-12-18', title: 'Course' })
      const trip = event({ date: '2026-10-05', endDate: '2026-10-30', title: 'Trip' })
      const sabbatical = event({ date: '2026-10-14', endDate: '2026-12-08', title: 'Sabbatical' })
      const gym = event({ date: '2026-10-13', allDay: false, startTime: '07:00', title: 'Gym' })
      const dentist = event({ date: '2026-10-15', allDay: false, startTime: '15:00', title: 'Dentist' })
      const all = [course, trip, sabbatical, gym, dentist]
      const byDay = occurrencesByDay(occurrencesInRange(all, week[0], week[6]), week[0], week[6])
      // Mid-month: the course and the trip run on as stripes; the sabbatical starts here, titled.
      const row = weekLines(week, byDay, { titled: 2 })
      expect(row.stripes[0].map(name)).toEqual(['Course×7', 'Trip×7'])
      expect(row.stripes[3].map(name)).toEqual(['Course~', 'Trip~'])
      expect(row.lines.map((lines) => lines.map(name))).toEqual([
        [],
        ['Gym'],
        ['Sabbatical×5'],
        ['Sabbatical~', 'Dentist'],
        ['Sabbatical~'],
        ['Sabbatical~'],
        ['Sabbatical~'],
      ])
      // The grid's first row names what is running on top lines of its own, then is a row like any other.
      const top = weekLines(week, byDay, { firstRow: true, titled: 2 })
      expect([top.named, top.stripes[0]]).toEqual([2, []])
      expect(top.lines.map((lines) => lines.map(name))).toEqual([
        ['Course×7', 'Trip×7'],
        ['Course~', 'Trip~', 'Gym'],
        ['Course~', 'Trip~', 'Sabbatical×5'],
        ['Course~', 'Trip~', 'Sabbatical~', 'Dentist'],
        ['Course~', 'Trip~', 'Sabbatical~'],
        ['Course~', 'Trip~', 'Sabbatical~'],
        ['Course~', 'Trip~', 'Sabbatical~'],
      ])
      // Up to `titled` of them, the earliest: a third running is a stripe.
      const retreat = event({ date: '2026-10-01', endDate: '2026-10-13', title: 'Retreat' })
      const three = occurrencesByDay(occurrencesInRange([...all, retreat], week[0], week[6]), week[0], week[6])
      const crowded = weekLines(week, three, { firstRow: true, titled: 2 })
      expect([crowded.named, crowded.lines[0].map(name), crowded.stripes[0].map(name)]).toEqual([
        2,
        ['Course×7', 'Retreat×2'],
        ['Trip×7'],
      ])
      // A row without long events running on has no stripes at all.
      const quiet = occurrencesByDay(occurrencesInRange([gym], week[0], week[6]), week[0], week[6])
      expect(weekLines(week, quiet).stripes).toEqual(Array(7).fill([]))
    })
  })
})

describe('agenda', () => {
  it('lists each occurrence once, one under way under today', () => {
    const trip = event({ date: '2026-10-08', endDate: '2026-10-12', title: 'Trip' })
    const dentist = event({ date: '2026-10-16', allDay: false, startTime: '15:00', title: 'Dentist' })
    const days = agendaDays(occurrencesInRange([trip, dentist], TODAY, '2026-11-30'), TODAY)
    expect(days.map((day) => [day.date, day.occurrences.map((o) => o.event.title)])).toEqual([
      [TODAY, ['Trip']],
      ['2026-10-16', ['Dentist']],
    ])
  })
})

describe('countdowns', () => {
  it('counts calendar days to the next occurrence', () => {
    const trip = countdownFor(event({ date: '2026-11-02', countdown: true }), TODAY)
    expect([trip.days, countdownLabel(trip)]).toEqual([23, '23 days'])
    expect(countdownLabel(countdownFor(event({ date: TODAY }), TODAY))).toBe('Today!')
    expect(countdownLabel(countdownFor(event({ date: '2026-10-11' }), TODAY))).toBe('Tomorrow')
    const birthday = countdownFor(event({ date: '1990-10-09', repeat: 'yearly' }), TODAY)
    expect([birthday.date, birthday.days, birthday.passed]).toEqual(['2027-10-09', 364, false])
  })

  it('says when one is under way, and when a one-off has passed', () => {
    const trip = countdownFor(event({ date: '2026-10-08', endDate: '2026-10-12' }), TODAY)
    expect([trip.ongoing, trip.days, countdownLabel(trip)]).toEqual([true, 0, 'Happening now'])
    const gone = countdownFor(event({ date: '2026-10-05', endDate: '2026-10-07' }), TODAY)
    expect([gone.passed, gone.days, countdownLabel(gone)]).toEqual([true, -3, 'Passed 3 days ago'])
    expect(countdownLabel(countdownFor(event({ date: '2026-10-09' }), TODAY))).toBe('Passed yesterday')
  })

  it('splits into a figure and a caption for the Countdowns list', () => {
    const figure = (date: string, endDate?: string) => countdownFigure(countdownFor(event({ date, endDate }), TODAY))
    expect(figure('2026-11-02')).toEqual({ figure: '23', caption: 'days' })
    expect(figure('2026-10-11')).toEqual({ figure: '1', caption: 'day' })
    expect(figure(TODAY)).toEqual({ figure: 'Today', caption: '' })
    expect(figure('2026-10-08', '2026-10-12')).toEqual({ figure: 'Now', caption: 'under way' })
    expect(figure('2026-10-09')).toEqual({ figure: '1', caption: 'day ago' })
    expect(figure('2026-10-01')).toEqual({ figure: '9', caption: 'days ago' })
  })

  describe('across a clock change', () => {
    const original = process.env.TZ
    beforeEach(() => {
      process.env.TZ = 'America/New_York'
    })
    afterEach(() => {
      if (original === undefined) delete process.env.TZ
      else process.env.TZ = original
    })

    it('never loses or gains a day', () => {
      expect(countdownFor(event({ date: '2026-03-09' }), '2026-03-07').days).toBe(2)
      expect(countdownFor(event({ date: '2026-11-02' }), '2026-10-31').days).toBe(2)
      expect(countdownFor(event({ date: '2027-03-14' }), '2026-03-07').days).toBe(372)
    })
  })

  it('sorts nearest first, passed last; the card features the pinned one while it is ahead', () => {
    const soon = countdownFor(event({ date: '2026-10-12', title: 'Soon' }), TODAY)
    const later = countdownFor(event({ date: '2026-12-24', title: 'Later' }), TODAY)
    const now = countdownFor(event({ date: '2026-10-09', endDate: '2026-10-11', title: 'Now' }), TODAY)
    const gone = countdownFor(event({ date: '2026-10-01', title: 'Gone' }), TODAY)
    const sorted = [later, gone, soon, now].sort(compareCountdowns)
    expect(sorted.map((c) => c.event.title)).toEqual(['Now', 'Soon', 'Later', 'Gone'])
    expect(featuredCountdown(sorted, 'nearest', later.event.id)?.event.title).toBe('Now')
    expect(featuredCountdown(sorted, 'pinned', later.event.id)?.event.title).toBe('Later')
    expect(featuredCountdown(sorted, 'pinned', gone.event.id)?.event.title).toBe('Now')
    expect(featuredCountdown([gone], 'nearest', '')).toBeUndefined()
  })
})

describe('quick add', () => {
  it('reads a weekday and a 24-hour time', () => {
    expect(parseQuickEvent('Dentist fri 15:00', TODAY)).toEqual({
      title: 'Dentist',
      date: '2026-10-16',
      startTime: '15:00',
    })
    // Said on a Saturday, "sat" is today.
    expect(parseQuickEvent('Dinner on Saturday at 7pm', TODAY)).toEqual({
      title: 'Dinner',
      date: TODAY,
      startTime: '19:00',
    })
  })

  it('reads month names either way round, rolling to next year once passed', () => {
    expect(parseQuickEvent("Mum's birthday Nov 3", TODAY)).toEqual({ title: "Mum's birthday", date: '2026-11-03' })
    expect(parseQuickEvent('Ski trip 2nd March', TODAY).date).toBe('2027-03-02')
    expect(parseQuickEvent('Party - Dec 31, 2027', TODAY)).toEqual({ title: 'Party', date: '2027-12-31' })
    expect(parseQuickEvent('Leap party Feb 29', TODAY).date).toBe('2028-02-29')
  })

  it('reads ISO dates, today and tomorrow, and 12-hour times', () => {
    expect(parseQuickEvent('Flight 2026-12-20 at 7am', TODAY)).toEqual({
      title: 'Flight',
      date: '2026-12-20',
      startTime: '07:00',
    })
    expect(parseQuickEvent('Call the bank tomorrow', TODAY)).toEqual({ title: 'Call the bank', date: '2026-10-11' })
    expect(parseQuickEvent('Midnight snack 12am', TODAY).startTime).toBe('00:00')
    expect(parseQuickEvent('Lunch 12:30pm', TODAY).startTime).toBe('12:30')
  })

  it('leaves words that only look like dates, and defaults to today', () => {
    expect(parseQuickEvent('Dinner with friends', TODAY)).toEqual({ title: 'Dinner with friends', date: TODAY })
    expect(parseQuickEvent('Meeting at 25:00', TODAY)).toEqual({ title: 'Meeting at 25:00', date: TODAY })
    expect(parseQuickEvent('Pay Feb 30', TODAY)).toEqual({ title: 'Pay Feb 30', date: TODAY })
    expect(parseQuickEvent('Nov 3', TODAY).title).toBe('')
  })

  it('reads a run of days into a first and last day, the end rolling into the next year', () => {
    // Said on Saturday, Oct 10 2026.
    expect(parseQuickEvent('Conference Dec 3 to Dec 5', TODAY)).toEqual({
      title: 'Conference',
      date: '2026-12-03',
      endDate: '2026-12-05',
    })
    expect(parseQuickEvent('Ski week Dec 12 - Dec 19', TODAY)).toEqual({
      title: 'Ski week',
      date: '2026-12-12',
      endDate: '2026-12-19',
    })
    expect(parseQuickEvent('Holiday Dec 20-27', TODAY)).toEqual({
      title: 'Holiday',
      date: '2026-12-20',
      endDate: '2026-12-27',
    })
    expect(parseQuickEvent('Trip Dec 20–Jan 3', TODAY)).toEqual({
      title: 'Trip',
      date: '2026-12-20',
      endDate: '2027-01-03',
    })
    expect(parseQuickEvent('Retreat 28 Dec - 3', TODAY)).toMatchObject({ date: '2026-12-28', endDate: '2027-01-03' })
    expect(parseQuickEvent('Camp from 2026-10-16 until 2026-10-18 at 9am', TODAY)).toEqual({
      title: 'Camp',
      date: '2026-10-16',
      endDate: '2026-10-18',
      startTime: '09:00',
    })
    const weekend = parseQuickEvent('Weekend away fri to sun', TODAY)
    expect(weekend).toMatchObject({ date: '2026-10-16', endDate: '2026-10-18' })
    expect(parseQuickEvent('Party Dec 31, 2027 – Jan 1', TODAY)).toMatchObject({
      date: '2027-12-31',
      endDate: '2028-01-01',
    })
    expect(parseQuickEvent('Same day Nov 3 to Nov 3', TODAY)).toEqual({ title: 'Same day', date: '2026-11-03' })
    // The first day alone takes the last one's month — the month before when it is later.
    expect(parseQuickEvent('Trip 3-5 Dec', TODAY)).toEqual({ title: 'Trip', date: '2026-12-03', endDate: '2026-12-05' })
    expect(parseQuickEvent('Holiday 20 to 27 Dec', TODAY)).toMatchObject({ date: '2026-12-20', endDate: '2026-12-27' })
    expect(parseQuickEvent('New Year 28-3 Jan', TODAY)).toMatchObject({ date: '2026-12-28', endDate: '2027-01-03' })
    expect(parseQuickEvent('Holiday Dec 20 - 27', TODAY)).toMatchObject({ date: '2026-12-20', endDate: '2026-12-27' })
    // Two numbers name no month: no run of days, and nothing refused.
    expect(parseQuickEvent('Kids party 3-5', TODAY)).toEqual({ title: 'Kids party 3-5', date: TODAY })
  })

  it('keeps a run of days under way this year, and names one that is not', () => {
    // Under way on Oct 10: this year's, not next.
    const course = parseQuickEvent('Course Oct 5 to Oct 20', TODAY)
    expect(course).toMatchObject({ date: '2026-10-05', endDate: '2026-10-20' })
    // Over: next year's.
    expect(parseQuickEvent('Fair Oct 1-3', TODAY)).toMatchObject({ date: '2027-10-01', endDate: '2027-10-03' })
    // Over New Year, said on Jan 1: the one that began last December.
    expect(parseQuickEvent('Trip Dec 20–Jan 3', '2027-01-01')).toMatchObject({
      date: '2026-12-20',
      endDate: '2027-01-03',
    })
    // Never filed on today for a day there isn't.
    const nov31 = parseQuickEvent('Holiday Nov 28 - Nov 31', TODAY)
    expect(nov31).toMatchObject({ date: TODAY, unreadable: 'Nov 28 - Nov 31' })
    expect(parseQuickEvent('Holiday Feb 30-Mar 2', TODAY).unreadable).toBe('Feb 30-Mar 2')
    // A dash that only joins words is no run of days.
    expect(parseQuickEvent('Call mum Nov 3 - 45 minutes', TODAY)).toEqual({
      title: 'Call mum - 45 minutes',
      date: '2026-11-03',
    })
    expect(parseQuickEvent('Talk to Sam fri', TODAY)).toEqual({ title: 'Talk to Sam', date: '2026-10-16' })
    expect(parseQuickEvent('Pizza fri - 7pm', TODAY)).toEqual({
      title: 'Pizza',
      date: '2026-10-16',
      startTime: '19:00',
    })
  })

  it('never takes a time written without a colon for the year', () => {
    // Before: 1430-11-03, and "Dec 20 0745" lost its date altogether.
    expect(parseQuickEvent('Standup Nov 3 1430', TODAY)).toEqual({ title: 'Standup 1430', date: '2026-11-03' })
    expect(parseQuickEvent('Flight Dec 20 0745', TODAY)).toEqual({ title: 'Flight 0745', date: '2026-12-20' })
    expect(parseQuickEvent('Gate 20 Dec 1145', TODAY)).toEqual({ title: 'Gate 1145', date: '2026-12-20' })
  })
})

describe('repeat labels', () => {
  it('say what happens on days a month or year lacks', () => {
    expect(repeatLabel({ date: '2026-01-31', repeat: 'monthly' })).toBe(
      'Every month on the 31st — the last day in shorter months',
    )
    expect(repeatLabel({ date: '2026-01-12', repeat: 'monthly' })).toBe('Every month on the 12th')
    expect(repeatLabel({ date: '2024-02-29', repeat: 'yearly' })).toContain('Feb 28 in other years')
    expect(repeatLabel({ date: '2026-01-31', repeat: 'none' })).toBeUndefined()
  })
})
