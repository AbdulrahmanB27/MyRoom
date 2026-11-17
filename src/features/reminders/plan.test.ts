import { describe, expect, it } from 'vitest'
import {
  DEFAULT_REMINDER_PREFS,
  MAX_PLANNED,
  clockOn,
  dueReminders,
  kindOn,
  planDays,
  planReminders,
  readPrefs,
  withKind,
  type ModuleReminders,
  type ReminderPrefs,
} from './plan'

// A Tuesday. Every moment below is built from local clock times, so the
// suite reads the same in any timezone.
const DAY = '2026-11-17'
const NEXT = '2026-11-18'
const at = (day: string, hours: number, minutes = 0) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, hours, minutes).getTime()
}
const endOfDay = (day: string) => at(day, 24) - 1

const ON: ReminderPrefs = { ...DEFAULT_REMINDER_PREFS, on: true }

const tasks: ModuleReminders = {
  moduleId: 'tasks',
  name: 'Tasks',
  basePath: 'tasks',
  reminders: [
    { kind: 'due', when: 'morning', day: DAY, text: '3 tasks to do today, 1 overdue' },
    { kind: 'due', when: 'morning', day: NEXT, text: '1 task to do today: Renew passport' },
  ],
}
const calendar: ModuleReminders = {
  moduleId: 'calendar',
  name: 'Calendar',
  basePath: 'calendar',
  reminders: [
    { kind: 'day', when: 'morning', day: DAY, text: 'Mum’s birthday · Dentist 15:00' },
    { kind: 'start', when: 'time', day: DAY, time: '15:00', id: 'e1', title: 'Dentist', text: '15:00 – 16:00', path: 'event/e1' },
  ],
}
const habits: ModuleReminders = {
  moduleId: 'habits',
  name: 'Habits',
  basePath: 'habits',
  reminders: [{ kind: 'open', when: 'evening', day: DAY, text: '2 of 5 habits still open today' }],
}

const plan = (overrides: Partial<Parameters<typeof planReminders>[0]> = {}) =>
  planReminders({
    now: at(DAY, 7),
    prefs: ON,
    modules: [tasks, calendar, habits],
    shell: 'simple',
    dayLabel: (day) => day,
    ...overrides,
  })

describe('the stored choice', () => {
  it('is off, with every kind on, until someone says otherwise', () => {
    expect(readPrefs(undefined)).toEqual(DEFAULT_REMINDER_PREFS)
    expect(readPrefs('on')).toEqual(DEFAULT_REMINDER_PREFS)
    expect(DEFAULT_REMINDER_PREFS).toMatchObject({ on: false, off: [], morningAt: '09:00', eveningAt: '20:00', leadMinutes: 15 })
  })

  it('keeps what is usable and puts the default where it is not', () => {
    const read = readPrefs({ on: true, off: ['tasks.due', 7, 'tasks.due'], morningAt: '7:30', eveningAt: '21:15', leadMinutes: 9999 })
    expect(read).toEqual({ on: true, off: ['tasks.due'], morningAt: '09:00', eveningAt: '21:15', leadMinutes: 720 })
    expect(readPrefs({ on: 'yes', leadMinutes: -5 })).toMatchObject({ on: false, leadMinutes: 0 })
    expect(readPrefs({ leadMinutes: '10', morningAt: '24:00' })).toMatchObject({ leadMinutes: 15, morningAt: '09:00' })
  })

  it('switches one kind off and on again, leaving the others', () => {
    const off = withKind(withKind(ON, 'tasks', 'due', false), 'calendar', 'start', false)
    expect(off.off).toEqual(['tasks.due', 'calendar.start'])
    expect(kindOn(off, 'tasks', 'due')).toBe(false)
    expect(kindOn(off, 'calendar', 'day')).toBe(true)
    expect(withKind(off, 'tasks', 'due', true).off).toEqual(['calendar.start'])
    expect(withKind(off, 'tasks', 'due', false).off).toEqual(['calendar.start', 'tasks.due'])
  })
})

describe('the days a plan covers', () => {
  it('start today and run on', () => {
    expect(planDays(at(DAY, 23, 59))).toEqual([DAY, NEXT, '2026-11-19'])
    expect(planDays(at('2026-12-31', 0), 2)).toEqual(['2026-12-31', '2027-01-01'])
  })

  it('put a clock time on its own local day', () => {
    expect(clockOn(DAY, '09:00')).toBe(at(DAY, 9))
    expect(clockOn(DAY, '23:45')).toBe(at(DAY, 23, 45))
  })
})

describe('the plan', () => {
  it('is empty while reminders are off', () => {
    expect(plan({ prefs: { ...ON, on: false } })).toEqual([])
  })

  it("gives a day's morning lines one notification, in module order, that opens the dashboard", () => {
    const morning = plan().find((reminder) => reminder.id === `morning:${DAY}`)
    expect(morning).toEqual({
      id: `morning:${DAY}`,
      at: at(DAY, 9),
      until: endOfDay(DAY),
      title: `Today · ${DAY}`,
      body: '3 tasks to do today, 1 overdue\nMum’s birthday · Dentist 15:00',
      path: '/simple',
    })
    expect(plan({ modules: [calendar, tasks] }).find((reminder) => reminder.id === `morning:${DAY}`)?.body).toBe(
      'Mum’s birthday · Dentist 15:00\n3 tasks to do today, 1 overdue',
    )
    expect(plan({ shell: 'room' }).find((reminder) => reminder.id === `morning:${DAY}`)?.path).toBe('/room/dashboard')
  })

  it("plans each day's morning on its own", () => {
    const next = plan().find((reminder) => reminder.id === `morning:${NEXT}`)
    expect(next).toMatchObject({ at: at(NEXT, 9), until: endOfDay(NEXT), body: '1 task to do today: Renew passport' })
  })

  it('puts a timed one the lead ahead of its moment, good until just after it, opening its item', () => {
    const dentist = plan().find((reminder) => reminder.title === 'Dentist')
    expect(dentist).toEqual({
      id: `calendar.start:e1:${DAY}T15:00`,
      at: at(DAY, 14, 45),
      until: at(DAY, 15, 5),
      title: 'Dentist',
      body: '15:00 – 16:00',
      path: '/simple/calendar/event/e1',
    })
    const atStart = plan({ prefs: { ...ON, leadMinutes: 0 } }).find((reminder) => reminder.title === 'Dentist')
    expect(atStart).toMatchObject({ id: dentist?.id, at: at(DAY, 15) })
  })

  it("makes an evening one the module's own, at the evening's hour", () => {
    const nudge = plan({ shell: 'room', prefs: { ...ON, eveningAt: '21:30' } }).find((reminder) => reminder.title === 'Habits')
    expect(nudge).toEqual({
      id: `habits.open:${DAY}`,
      at: at(DAY, 21, 30),
      until: endOfDay(DAY),
      title: 'Habits',
      body: '2 of 5 habits still open today',
      path: '/room/habits',
    })
  })

  it('leaves out the kinds switched off', () => {
    const quiet = plan({ prefs: { ...ON, off: ['tasks.due', 'calendar.start', 'habits.open'] } })
    expect(quiet.map((reminder) => reminder.id)).toEqual([`morning:${DAY}`])
    expect(quiet[0].body).toBe('Mum’s birthday · Dentist 15:00')
    // A morning with every line switched off is no notification at all.
    const none = plan({ prefs: { ...ON, off: ['tasks.due', 'calendar.day', 'calendar.start', 'habits.open'] } })
    expect(none).toEqual([])
  })

  it('comes soonest first', () => {
    expect(plan().map((reminder) => reminder.id)).toEqual([
      `morning:${DAY}`,
      `calendar.start:e1:${DAY}T15:00`,
      `habits.open:${DAY}`,
      `morning:${NEXT}`,
    ])
  })

  it('drops what is past for good, and keeps what a PC waking late may still show', () => {
    // 15:06: the dentist began six minutes ago; the morning is still good until the day ends.
    const late = plan({ now: at(DAY, 15, 6) })
    expect(late.map((reminder) => reminder.id)).toEqual([`morning:${DAY}`, `habits.open:${DAY}`, `morning:${NEXT}`])
    expect(plan({ now: at(DAY, 15, 5) }).some((reminder) => reminder.title === 'Dentist')).toBe(true)
    expect(plan({ now: at(NEXT, 0) }).map((reminder) => reminder.id)).toEqual([`morning:${NEXT}`])
  })

  it('carries no more than the raiser keeps', () => {
    const many: ModuleReminders = {
      ...calendar,
      reminders: Array.from({ length: MAX_PLANNED + 20 }, (_, index) => ({
        kind: 'start',
        when: 'time' as const,
        day: DAY,
        time: '15:00',
        id: `e${index}`,
        title: `Event ${index}`,
        text: '15:00',
      })),
    }
    expect(plan({ modules: [many] })).toHaveLength(MAX_PLANNED)
  })
})

describe('what is due', () => {
  it('is what has come, is still good and was never raised', () => {
    const planned = plan()
    const ids = (now: number, raised: string[] = []) => dueReminders(planned, now, new Set(raised)).map((reminder) => reminder.id)
    expect(ids(at(DAY, 8, 59))).toEqual([])
    expect(ids(at(DAY, 9))).toEqual([`morning:${DAY}`])
    expect(ids(at(DAY, 9), [`morning:${DAY}`])).toEqual([])
    // Asleep through the morning and the dentist: on waking at 16:00 only the morning is still worth showing.
    expect(ids(at(DAY, 16))).toEqual([`morning:${DAY}`])
    expect(ids(at(DAY, 14, 45), [`morning:${DAY}`])).toEqual([`calendar.start:e1:${DAY}T15:00`])
    expect(ids(at(DAY, 20), [`morning:${DAY}`])).toEqual([`habits.open:${DAY}`])
    // The next day, yesterday's are no longer raised.
    expect(ids(at(NEXT, 9, 30))).toEqual([`morning:${NEXT}`])
  })
})
