import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createSettingsService } from '@/core/settings/settingsService'
import { DEFAULT_EVENT_COLOR } from './schema'
import { createCalendarService, eventProblem } from './services/calendar.service'

// A Saturday.
const TODAY = '2026-10-10'

function service() {
  return createCalendarService(createMemoryStorage())
}

describe('events', () => {
  it('creates tidy events: trimmed, one-day without an end, no times on all-day', async () => {
    const calendar = service()
    const event = await calendar.createEvent({
      title: '  Trip to Lisbon  ',
      date: '2026-11-02',
      endDate: '2026-11-02',
      allDay: true,
      startTime: '09:00',
      notes: ' pack light ',
    })
    expect(event).toMatchObject({
      title: 'Trip to Lisbon',
      date: '2026-11-02',
      allDay: true,
      notes: 'pack light',
      color: DEFAULT_EVENT_COLOR,
      repeat: 'none',
      countdown: false,
      archived: false,
    })
    expect(event.endDate).toBeUndefined()
    expect(event.startTime).toBeUndefined()
  })

  it('refuses what is not an event, saying why', async () => {
    const calendar = service()
    await expect(calendar.createEvent({ title: '  ', date: TODAY })).rejects.toThrow('needs a title')
    await expect(calendar.createEvent({ title: 'X', date: '2026-02-30' })).rejects.toThrow('needs a date')
    await expect(calendar.createEvent({ title: 'X', date: TODAY, endDate: '2026-10-09' })).rejects.toThrow(
      'ends before it starts',
    )
    await expect(calendar.createEvent({ title: 'X', date: TODAY, allDay: false })).rejects.toThrow('start time')
    await expect(
      calendar.createEvent({ title: 'X', date: TODAY, allDay: false, startTime: '15:00', endTime: '14:00' }),
    ).rejects.toThrow('ends before it starts')
    // Over several days the end time is on the last day: any time will do.
    expect(
      eventProblem({
        title: 'X',
        date: TODAY,
        endDate: '2026-10-11',
        allDay: false,
        startTime: '18:00',
        endTime: '09:00',
      }),
    ).toBeUndefined()
  })

  it('updates as a whole: switching to all day drops the times', async () => {
    const calendar = service()
    const dentist = await calendar.createEvent({
      title: 'Dentist',
      date: '2026-10-16',
      allDay: false,
      startTime: '15:00',
      endTime: '15:45',
    })
    expect(dentist).toMatchObject({ startTime: '15:00', endTime: '15:45' })
    const moved = await calendar.updateEvent(dentist.id, { date: '2026-10-17', allDay: true })
    expect(moved).toMatchObject({ title: 'Dentist', date: '2026-10-17', allDay: true })
    expect(moved.startTime).toBeUndefined()
    expect(moved.endTime).toBeUndefined()
    await expect(calendar.updateEvent(dentist.id, { title: '' })).rejects.toThrow('needs a title')
    await expect(calendar.updateEvent('missing', { title: 'X' })).rejects.toThrow('not found')
  })

  it('archives, restores and deletes', async () => {
    const calendar = service()
    const event = await calendar.createEvent({ title: 'Old plan', date: '2026-10-01' })
    await calendar.archiveEvent(event.id)
    expect(await calendar.listEvents()).toEqual([])
    expect((await calendar.listEvents({ archived: true })).map((e) => e.title)).toEqual(['Old plan'])
    expect(await calendar.occurrences('2026-10-01', '2026-10-31')).toEqual([])
    await calendar.restoreEvent(event.id)
    expect((await calendar.listEvents()).map((e) => e.title)).toEqual(['Old plan'])
    await calendar.deleteEvent(event.id)
    expect(await calendar.getEvent(event.id)).toBeUndefined()
  })

  it('searches titles and notes of active events', async () => {
    const calendar = service()
    await calendar.createEvent({ title: 'Concert', date: '2026-11-20', notes: 'Row F, seats 12–13' })
    await calendar.createEvent({ title: 'Seat belt check', date: '2026-10-20' })
    const hidden = await calendar.createEvent({ title: 'Seats at the old place', date: '2026-10-21' })
    await calendar.archiveEvent(hidden.id)
    expect((await calendar.searchEvents('seat')).map((e) => e.title)).toEqual(['Seat belt check', 'Concert'])
    expect(await calendar.searchEvents('  ')).toEqual([])
  })

  it('quick add reads the date and time out of the line', async () => {
    const event = await service().quickAdd('Dentist fri 15:00', { today: TODAY })
    expect(event).toMatchObject({ title: 'Dentist', date: '2026-10-16', allDay: false, startTime: '15:00' })
    // All date and no title: the words stay as the title, never refused.
    expect(await service().quickAdd('tomorrow 3pm', { today: TODAY })).toMatchObject({
      title: 'tomorrow 3pm',
      date: '2026-10-11',
      startTime: '15:00',
    })
    await expect(service().quickAdd('   ', { today: TODAY })).rejects.toThrow('needs a title')
  })

  it('quick add without a date lands on the open day; a date in the line still counts from today', async () => {
    const calendar = service()
    expect(await calendar.quickAdd('Picnic', { today: TODAY, day: '2026-10-24' })).toMatchObject({
      date: '2026-10-24',
      allDay: true,
    })
    expect((await calendar.quickAdd('Dentist fri 3pm', { today: TODAY, day: '2026-10-24' })).date).toBe('2026-10-16')
    expect((await calendar.quickAdd('Swim', { today: TODAY, day: 'not a day' })).date).toBe(TODAY)
  })

  it('quick add makes a run of days one long event, and refuses days there are not', async () => {
    const calendar = service()
    expect(await calendar.quickAdd('Holiday Dec 20-27', { today: TODAY, day: '2026-10-24' })).toMatchObject({
      title: 'Holiday',
      date: '2026-12-20',
      endDate: '2026-12-27',
      allDay: true,
    })
    await expect(calendar.quickAdd('Trip Nov 28 - Nov 31', { today: TODAY })).rejects.toThrow('Nov 28 - Nov 31')
    expect(await calendar.listEvents()).toHaveLength(1)
  })
})

describe('countdowns and the card', () => {
  async function seeded() {
    const storage = createMemoryStorage()
    const calendar = createCalendarService(storage)
    const lisbon = await calendar.createEvent({ title: 'Lisbon', date: '2026-11-02', countdown: true })
    const birthday = await calendar.createEvent({
      title: 'Birthday',
      date: '1990-10-20',
      repeat: 'yearly',
      countdown: true,
    })
    const gone = await calendar.createEvent({ title: 'Exam', date: '2026-10-01', countdown: true })
    await calendar.createEvent({ title: 'Dentist', date: '2026-10-16', allDay: false, startTime: '15:00' })
    await calendar.createEvent({ title: 'Swim', date: '2026-10-05', repeat: 'weekly' })
    return { storage, calendar, lisbon, birthday, gone }
  }

  it('lists countdowns nearest first, passed one-offs last', async () => {
    const { calendar, birthday } = await seeded()
    const { countdowns, pinnedId, featuredId } = await calendar.getCountdowns(TODAY)
    expect(countdowns.map((c) => [c.event.title, c.date, c.days])).toEqual([
      ['Birthday', '2026-10-20', 10],
      ['Lisbon', '2026-11-02', 23],
      ['Exam', '2026-10-01', -9],
    ])
    expect(pinnedId).toBeUndefined()
    expect(featuredId).toBe(birthday.id)
  })

  it('pinning features that countdown on the card; unpinning goes back to the nearest', async () => {
    const { storage, calendar, lisbon, birthday, gone } = await seeded()
    await calendar.pinCountdown(lisbon.id)
    expect(await createSettingsService(storage).getModuleSettings('calendar', {})).toMatchObject({
      cardShows: 'pinned',
      pinnedCountdown: lisbon.id,
    })
    expect(await calendar.getCountdowns(TODAY)).toMatchObject({ pinnedId: lisbon.id, featuredId: lisbon.id })
    expect((await calendar.getCardOverview(TODAY)).featured?.event.title).toBe('Lisbon')
    // A pinned one-off that has passed gives the card back to the nearest.
    await calendar.pinCountdown(gone.id)
    expect((await calendar.getCardOverview(TODAY)).featured?.event.id).toBe(birthday.id)
    await calendar.pinCountdown(null)
    expect(await calendar.getCountdowns(TODAY)).toMatchObject({ pinnedId: undefined, featuredId: birthday.id })
  })

  it('the card: the featured countdown, then the next few events without it', async () => {
    const { calendar } = await seeded()
    const card = await calendar.getCardOverview(TODAY)
    expect(card.featured?.event.title).toBe('Birthday')
    expect(card.hasEvents).toBe(true)
    expect(card.upcoming.map((o) => [o.event.title, o.date])).toEqual([
      ['Swim', '2026-10-12'],
      ['Dentist', '2026-10-16'],
      ['Swim', '2026-10-19'],
    ])
    expect(await service().getCardOverview(TODAY)).toEqual({ featured: undefined, upcoming: [], hasEvents: false })
  })

  it("today's colour is the first event's", async () => {
    const calendar = service()
    expect(await calendar.todayColor(TODAY)).toBeUndefined()
    await calendar.createEvent({ title: 'Late', date: TODAY, allDay: false, startTime: '20:00', color: '#3d6cb4' })
    await calendar.createEvent({ title: 'All day', date: TODAY, color: '#41845a' })
    expect(await calendar.todayColor(TODAY)).toBe('#41845a')
  })

  it('the card shows the long event under way, and the next events without it', async () => {
    const calendar = service()
    const course = await calendar.createEvent({ title: 'Course', date: '2026-10-01', endDate: '2026-11-09' })
    await calendar.createEvent({ title: 'Trip', date: '2026-10-08', endDate: '2026-10-12' })
    await calendar.createEvent({ title: 'Dentist', date: '2026-10-16' })
    const card = await calendar.getCardOverview(TODAY, new Date(2026, 9, 10, 12))
    // The trip ends first, so it is the one with its bar; the course stays in the list.
    expect(card.underWay?.occurrence.event.title).toBe('Trip')
    expect(card.underWay?.progress).toMatchObject({ day: 3, days: 5, daysLeft: 2 })
    expect(card.upcoming.map((o) => o.event.title)).toEqual(['Course', 'Dentist'])
    const { progress } = await calendar.nextOf(course, TODAY, new Date(2026, 9, 10, 12))
    expect(progress).toMatchObject({ day: 10, days: 40, daysLeft: 30 })
  })
})

describe('repeats', () => {
  it("stores only what a rule needs: a plain weekly event as it always was", async () => {
    const calendar = service()
    // Saturday's own weekday, every 1: nothing more than 'weekly'.
    const plain = await calendar.createEvent({
      title: 'Market',
      date: TODAY,
      repeat: 'weekly',
      repeatDays: [6],
      repeatEvery: 1,
      repeatMonthly: 'nth',
    })
    expect(plain).toMatchObject({ repeat: 'weekly' })
    expect([plain.repeatDays, plain.repeatEvery, plain.repeatMonthly]).toEqual([undefined, undefined, undefined])
    const club = await calendar.createEvent({
      title: 'Club',
      date: '2026-10-06',
      repeat: 'weekly',
      repeatDays: [4, 2, 2],
      repeatEvery: 2,
      repeatCount: 6,
    })
    expect(club).toMatchObject({ repeatDays: [2, 4], repeatEvery: 2, repeatCount: 6 })
    // A 5th Saturday (Oct 31) can't be every month's: it is the last Saturday.
    const last = await calendar.createEvent({ title: 'Swap', date: '2026-10-31', repeat: 'monthly', repeatMonthly: 'nth' })
    expect(last.repeatMonthly).toBe('last')
    // Turning the repeat off drops every part of it.
    const off = await calendar.updateEvent(club.id, { repeat: 'none' })
    expect([off.repeatDays, off.repeatEvery, off.repeatCount]).toEqual([undefined, undefined, undefined])
  })

  it('refuses a repeat that makes no sense, saying why', () => {
    const base = { title: 'X', date: TODAY }
    expect(eventProblem({ ...base, repeat: 'weekly', repeatDays: [] })).toContain('at least one day')
    expect(eventProblem({ ...base, repeat: 'weekly', repeatDays: [7] })).toBe('unknown weekday')
    expect(eventProblem({ ...base, repeat: 'daily', repeatEvery: 0 })).toContain('1 to 99')
    expect(eventProblem({ ...base, repeat: 'daily', repeatUntil: '2026-10-09' })).toContain('ends before it starts')
    expect(eventProblem({ ...base, repeat: 'daily', repeatUntil: '' })).toContain('last day')
    expect(eventProblem({ ...base, repeat: 'daily', repeatCount: 1000 })).toContain('1 to 999 times')
    expect(eventProblem({ ...base, repeat: 'daily', repeatUntil: '2026-12-01', repeatCount: 3 })).toContain('not both')
    // A one-off ignores whatever repeat parts came with it.
    expect(eventProblem({ ...base, repeat: 'none', repeatDays: [] })).toBeUndefined()
    // The first day is the first occurrence: its weekday is ticked, a 'last' rule starts on a last.
    expect(eventProblem({ ...base, date: '2026-11-09', repeat: 'weekly', repeatDays: [2, 4] })).toContain('weekday it starts')
    expect(eventProblem({ ...base, repeat: 'monthly', repeatMonthly: 'last' })).toContain('not the last')
    expect(eventProblem({ ...base, date: '2026-11-27', repeat: 'monthly', repeatMonthly: 'last' })).toBeUndefined()
    // A series with every time deleted never happens.
    expect(eventProblem({ ...base, repeat: 'weekly', repeatCount: 1, skipDates: [TODAY] })).toContain('deleted')
  })

  it('deletes one occurrence of a series, and puts it back', async () => {
    const calendar = service()
    const swim = await calendar.createEvent({ title: 'Swim', date: '2026-10-05', repeat: 'weekly' })
    await calendar.skipOccurrence(swim.id, '2026-10-12')
    const days = async () => (await calendar.occurrences('2026-10-01', '2026-10-31')).map((o) => o.date)
    expect(await days()).toEqual(['2026-10-05', '2026-10-19', '2026-10-26'])
    await calendar.restoreOccurrence(swim.id, '2026-10-12')
    expect(await days()).toEqual(['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'])
    // Emptied, the list stays a list: another PC's deletions and Undos merge with it as a set.
    expect((await calendar.getEvent(swim.id))?.skipDates).toEqual([])
    const party = await calendar.createEvent({ title: 'Party', date: TODAY })
    await expect(calendar.skipOccurrence(party.id, TODAY)).rejects.toThrow('only a repeating event')
  })

  it('refuses to delete a day the series no longer has, so an Undo never brings back an older deletion', async () => {
    const calendar = service()
    const course = await calendar.createEvent({ title: 'Course', date: '2026-10-06', repeat: 'weekly', repeatCount: 3 })
    await calendar.skipOccurrence(course.id, '2026-10-06')
    await expect(calendar.skipOccurrence(course.id, '2026-10-06')).rejects.toThrow('no occurrence')
    await expect(calendar.skipOccurrence(course.id, '2026-10-27')).rejects.toThrow('no occurrence')
    await expect(calendar.skipOccurrence(course.id, '2026-10-07')).rejects.toThrow('no occurrence')
    expect((await calendar.getEvent(course.id))?.skipDates).toEqual(['2026-10-06'])
  })

  it('the week-start setting never moves a series: every other weekend stays a weekend', async () => {
    const storage = createMemoryStorage()
    const calendar = createCalendarService(storage)
    await calendar.createEvent({ title: 'Weekend', date: '2026-11-14', repeat: 'weekly', repeatDays: [0, 6], repeatEvery: 2 })
    const days = async () => (await calendar.occurrences('2026-11-01', '2026-11-30')).map((o) => o.date)
    expect(await days()).toEqual(['2026-11-14', '2026-11-15', '2026-11-28', '2026-11-29'])
    await createSettingsService(storage).updateModuleSettings('calendar', { weekStartsOn: 'sunday' })
    expect(await days()).toEqual(['2026-11-14', '2026-11-15', '2026-11-28', '2026-11-29'])
  })
})

describe('the dashboard insight', () => {
  it("this week's count, the month ahead day by day, the countdown and what's under way", async () => {
    const calendar = service()
    await calendar.createEvent({ title: 'Course', date: '2026-10-01', endDate: '2026-10-14' })
    await calendar.createEvent({ title: 'Gym', date: '2026-10-06', repeat: 'weekly', repeatDays: [2, 4] })
    await calendar.createEvent({ title: 'Lisbon', date: '2026-11-02', countdown: true })
    await calendar.createEvent({ title: 'Trip', date: '2026-10-12', endDate: '2026-10-14' })
    const insight = await calendar.getInsight(TODAY, new Date(2026, 9, 10, 9))
    // Mon Oct 5 – Sun Oct 11: the gym on Tuesday and Thursday; the course began the week before.
    expect(insight.week).toEqual({ from: '2026-10-05', to: '2026-10-11', count: 2 })
    expect(insight.ahead).toHaveLength(31)
    // Sat to Thu: the trip once, on Monday, its first day; the gym on Tuesday and Thursday. The course is under way.
    expect(insight.ahead.slice(0, 6).map((day) => day.count)).toEqual([0, 0, 1, 1, 0, 1])
    expect(insight.featured?.event.title).toBe('Lisbon')
    expect(insight.underWay.map((u) => [u.occurrence.event.title, u.progress.daysLeft])).toEqual([['Course', 4]])
    expect(insight.next?.event.title).toBe('Trip')
  })

  it('next up leaves out what is already over today', async () => {
    const calendar = service()
    await calendar.createEvent({ title: 'Standup', date: TODAY, allDay: false, startTime: '09:00', endTime: '09:15' })
    await calendar.createEvent({ title: 'Review', date: TODAY, allDay: false, startTime: '16:00' })
    expect((await calendar.getInsight(TODAY, new Date(2026, 9, 10, 8)))?.next?.event.title).toBe('Standup')
    expect((await calendar.getInsight(TODAY, new Date(2026, 9, 10, 15)))?.next?.event.title).toBe('Review')
    expect((await calendar.getInsight(TODAY, new Date(2026, 9, 10, 17)))?.next).toBeUndefined()
  })
})
