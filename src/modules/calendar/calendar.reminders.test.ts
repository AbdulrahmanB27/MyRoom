import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { calendarReminders } from './reminders'
import { createCalendarService } from './services/calendar.service'
import { formatTime } from './utils/format'

// A Saturday, a Sunday, a Monday.
const DAYS = ['2026-10-10', '2026-10-11', '2026-10-12']

async function planned(make: (calendar: ReturnType<typeof createCalendarService>) => Promise<unknown>) {
  const storage = createMemoryStorage()
  await make(createCalendarService(storage))
  return calendarReminders.plan(storage, DAYS)
}

describe('what Calendar reminds about', () => {
  it('names the events that start on a day, all-day first, and each timed one again ahead of its start', async () => {
    let dentist = ''
    const reminders = await planned(async (calendar) => {
      dentist = (await calendar.createEvent({ title: 'Dentist', date: DAYS[0], allDay: false, startTime: '15:00', endTime: '16:00' })).id
      await calendar.createEvent({ title: 'Mum’s birthday', date: '1960-10-10', repeat: 'yearly' })
    })
    expect(reminders).toEqual([
      { kind: 'day', when: 'morning', day: DAYS[0], text: `Mum’s birthday · Dentist ${formatTime('15:00')}` },
      {
        kind: 'start',
        when: 'time',
        day: DAYS[0],
        time: '15:00',
        id: dentist,
        title: 'Dentist',
        text: `${formatTime('15:00')} – ${formatTime('16:00')}`,
        path: `event/${dentist}`,
      },
    ])
  })

  it('names a trip on its first day, not on every day it runs', async () => {
    const reminders = await planned((calendar) => calendar.createEvent({ title: 'Trip', date: '2026-10-09', endDate: DAYS[2] }))
    expect(reminders).toEqual([])
    const starting = await planned((calendar) => calendar.createEvent({ title: 'Trip', date: DAYS[1], endDate: '2026-10-20' }))
    expect(starting).toEqual([{ kind: 'day', when: 'morning', day: DAYS[1], text: 'Trip' }])
  })

  it('reminds of each time a repeating event comes, and counts a full day past three names', async () => {
    const reminders = await planned(async (calendar) => {
      await calendar.createEvent({ title: 'Standup', date: '2026-10-01', allDay: false, startTime: '09:30', repeat: 'daily' })
      for (const title of ['A', 'B', 'C', 'D']) await calendar.createEvent({ title, date: DAYS[2] })
    })
    const starts = reminders.filter((reminder) => reminder.when === 'time')
    expect(starts.map((reminder) => `${reminder.day} ${reminder.when === 'time' && reminder.time}`)).toEqual(
      DAYS.map((day) => `${day} 09:30`),
    )
    expect(new Set(starts.map((reminder) => reminder.when === 'time' && reminder.id)).size).toBe(1)
    const monday = reminders.find((reminder) => reminder.when === 'morning' && reminder.day === DAYS[2])
    expect(monday?.text).toBe('A · B · C · +2 more')
  })

  it('leaves out archived events, and says nothing on a free day', async () => {
    const reminders = await planned(async (calendar) => {
      const event = await calendar.createEvent({ title: 'Gone', date: DAYS[0] })
      await calendar.archiveEvent(event.id)
    })
    expect(reminders).toEqual([])
  })
})
