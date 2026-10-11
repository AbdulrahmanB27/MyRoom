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
      'before the first',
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
})
