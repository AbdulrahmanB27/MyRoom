import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createLinkService } from '@/core/links/linkService'
import { runBootMigrations } from '@/core/storage/migrations'
import { addDays, parseDateKey, todayKey } from '@/core/utils/dates'
import type { BaseEntity } from '@/core/types'
import {
  SCHEDULE_DAYS_COLLECTION,
  SCHEDULE_TEMPLATES_COLLECTION,
  type ScheduleDay,
  type ScheduleTemplate,
} from './schema'
import { createScheduleService } from './services/schedule.service'
import { formatDuration, formatHour, sleepHoursOnDate, sleepMinutes } from './utils/time'

function service() {
  return createScheduleService(createMemoryStorage())
}

/** A weekday near today (templates differ by day type). */
function someWeekday(): string {
  let date = todayKey()
  while ([0, 6].includes(parseDateKey(date).getDay())) date = addDays(date, -1)
  return date
}

describe('categories', () => {
  it('seeds sleep + starters once, sleep first', async () => {
    const schedule = service()
    const categories = await schedule.listCategories()
    expect(categories.map((c) => c.name)).toEqual(['Sleep', 'Deep work', 'Leisure'])
    expect(categories[0].system).toBe('sleep')
    // A second read never re-seeds.
    expect((await schedule.listCategories()).length).toBe(3)
  })

  it('seeds once when several surfaces load at the same time', async () => {
    const storage = createMemoryStorage()
    // The room preview, the widget and the open view each make their own service.
    const surfaces = [createScheduleService(storage), createScheduleService(storage), createScheduleService(storage)]
    await Promise.all(surfaces.map((surface) => surface.listCategories()))
    const categories = await createScheduleService(storage).listCategories(true)
    expect(categories.map((c) => c.name)).toEqual(['Sleep', 'Deep work', 'Leisure'])
  })

  it('a first load racing the boot migration still ends with one Sleep', async () => {
    // Stagger the first load by 0..7 microtask hops to cover every interleaving.
    for (let hops = 0; hops < 8; hops++) {
      const storage = createMemoryStorage()
      // Sleep logged in the Habits day tracker before it moved here.
      await storage
        .store<BaseEntity & { date: string; sleepStart: string; sleepEnd: string }>('habits.day-logs')
        .create({ date: '2026-07-01', sleepStart: '23:00', sleepEnd: '07:00' })
      let firstLoad = Promise.resolve()
      for (let i = 0; i < hops; i++) firstLoad = firstLoad.then()
      await Promise.all([
        runBootMigrations(storage),
        firstLoad.then(() => createScheduleService(storage).listCategories()),
      ])
      const categories = await createScheduleService(storage).listCategories(true)
      const sleep = categories.filter((c) => c.system === 'sleep')
      expect(sleep, `${hops} hops`).toHaveLength(1)
      expect((await createScheduleService(storage).getDay('2026-07-01')).slots[2]).toBe(sleep[0].id)
    }
  })

  it('creates, renames, archives — but never archives sleep', async () => {
    const schedule = service()
    const gym = await schedule.createCategory({ name: '  Gym  ' })
    expect(gym.name).toBe('Gym')
    await schedule.updateCategory(gym.id, { name: 'Training' })
    await schedule.archiveCategory(gym.id)
    expect((await schedule.listCategories()).some((c) => c.id === gym.id)).toBe(false)
    expect((await schedule.listCategories(true)).find((c) => c.id === gym.id)?.name).toBe('Training')
    const sleep = (await schedule.listCategories())[0]
    await expect(schedule.archiveCategory(sleep.id)).rejects.toThrow(/built in/)
    await expect(schedule.createCategory({ name: '   ' })).rejects.toThrow(/name/)
  })

  it('deleting a category empties the hours it held, on days and in the ideal — never sleep', async () => {
    const schedule = service()
    const gym = await schedule.createCategory({ name: 'Gym' })
    const [sleep, deep] = await schedule.listCategories()
    const day = someWeekday()
    await schedule.paintSlots(day, [7, 8], gym.id)
    await schedule.paintSlots(day, [9], deep.id)
    await schedule.paintSlots(addDays(day, -1), [18], gym.id)
    await schedule.paintTemplateSlots('weekday', [7], gym.id)
    expect(await schedule.categoryUsage(gym.id)).toEqual({ hours: 3, days: 2, idealHours: 1 })

    await schedule.deleteCategory(gym.id)
    expect((await schedule.listCategories(true)).some((c) => c.id === gym.id)).toBe(false)
    const after = await schedule.getDay(day)
    expect(after.slots.slice(7, 10)).toEqual([null, null, deep.id])
    expect((await schedule.getDay(addDays(day, -1))).slots[18]).toBeNull()
    expect((await schedule.getTemplates()).weekday.slots[7]).toBeNull()
    expect(await schedule.categoryUsage(gym.id)).toEqual({ hours: 0, days: 0, idealHours: 0 })
    await expect(schedule.deleteCategory(sleep.id)).rejects.toThrow(/built in/)
  })

  it('a paint landing during a category delete keeps its hours, and the category takes its links', async () => {
    const storage = createMemoryStorage()
    const schedule = createScheduleService(storage)
    const links = createLinkService(storage)
    const gym = await schedule.createCategory({ name: 'Gym' })
    const [, deep] = await schedule.listCategories()
    const ref = { module: 'schedule', type: 'schedule-category', id: gym.id }
    await links.create(ref, { module: 'goals', type: 'goal', id: 'g1' })
    const day = someWeekday()
    await schedule.paintSlots(day, [7, 8], gym.id)

    await Promise.all([schedule.deleteCategory(gym.id), schedule.paintSlots(day, [12], deep.id)])
    const after = await schedule.getDay(day)
    expect(after.slots[7]).toBeNull()
    expect(after.slots[12]).toBe(deep.id)
    expect(await links.listFor(ref)).toHaveLength(0)
  })
})

describe('painting', () => {
  it('paints, erases, and rejects unknown categories', async () => {
    const schedule = service()
    const [, work] = await schedule.listCategories()
    const date = todayKey()
    let day = await schedule.paintSlots(date, [9, 10, 11], work.id)
    expect(day.slots[9]).toBe(work.id)
    expect(day.slots[8]).toBeNull()
    day = await schedule.paintSlots(date, [10], null)
    expect(day.slots[10]).toBeNull()
    expect(day.slots[11]).toBe(work.id)
    await expect(schedule.paintSlots(date, [5], 'nope')).rejects.toThrow(/unknown/)
  })

  it('getDay returns a virtual empty day without persisting', async () => {
    const schedule = service()
    const day = await schedule.getDay('2026-01-05')
    expect(day.slots).toHaveLength(24)
    expect(day.slots.every((slot) => slot === null)).toBe(true)
  })
})

describe('sleep', () => {
  it('stores times and paints the covered hours of that date', async () => {
    const schedule = service()
    const date = todayKey()
    const day = await schedule.setSleep(date, { sleepStart: '23:00', sleepEnd: '07:00', sleepQuality: 4 })
    const sleep = (await schedule.listCategories())[0]
    expect(day.sleepStart).toBe('23:00')
    expect(day.sleepQuality).toBe(4)
    // Morning head 0–6 and the bedtime tail hour 23 on the same column.
    for (const hour of [0, 3, 6, 23]) expect(day.slots[hour]).toBe(sleep.id)
    expect(day.slots[7]).toBeNull()
  })

  it('re-setting sleep clears only its own cells; explicit paint wins', async () => {
    const schedule = service()
    const [sleep, work] = await schedule.listCategories()
    const date = todayKey()
    await schedule.paintSlots(date, [6], work.id)
    await schedule.setSleep(date, { sleepStart: '23:00', sleepEnd: '07:00' })
    let day = await schedule.getDay(date)
    expect(day.slots[6]).toBe(work.id) // hand-painted survives the fill
    expect(day.slots[5]).toBe(sleep.id)
    await schedule.setSleep(date, { sleepStart: '01:00', sleepEnd: '05:00' })
    day = await schedule.getDay(date)
    expect(day.slots[23]).toBeNull() // old tail cleared
    expect(day.slots[2]).toBe(sleep.id)
    expect(day.slots[6]).toBe(work.id)
  })
})

describe('fill helpers', () => {
  it('copy yesterday and apply ideal fill empty cells only', async () => {
    const schedule = service()
    const [, work, leisure] = await schedule.listCategories()
    const date = someWeekday()
    const yesterday = addDays(date, -1)
    await schedule.paintSlots(yesterday, [9, 10], work.id)
    await schedule.paintSlots(date, [9], leisure.id)
    let day = await schedule.copyPreviousDay(date)
    expect(day.slots[9]).toBe(leisure.id) // existing paint wins
    expect(day.slots[10]).toBe(work.id)

    await schedule.paintTemplateSlots('weekday', [10, 11], leisure.id)
    day = await schedule.applyIdeal(date)
    expect(day.slots[10]).toBe(work.id) // copied cell wins over ideal
    expect(day.slots[11]).toBe(leisure.id)
  })

  it('keeps one ideal per day type when surfaces load at once', async () => {
    const storage = createMemoryStorage()
    // The ideal view and the balance view both read the templates on open.
    await Promise.all([createScheduleService(storage).getTemplates(), createScheduleService(storage).getBalance()])
    const templates = await storage.store<ScheduleTemplate>(SCHEDULE_TEMPLATES_COLLECTION).list({})
    expect(templates.map((t) => t.dayType).sort()).toEqual(['weekday', 'weekend'])
  })
})

describe('balance', () => {
  it('compares actual against the day-type ideal over the range', async () => {
    const schedule = service()
    const [, work] = await schedule.listCategories()
    const today = todayKey()
    await schedule.paintSlots(today, [9, 10, 11], work.id)
    await schedule.setSleep(today, { sleepStart: '23:00', sleepEnd: '07:00' })
    // Ideal: 2h work on both day types → 7 days × 2h = 14h ideal.
    await schedule.paintTemplateSlots('weekday', [9, 10], work.id)
    await schedule.paintTemplateSlots('weekend', [9, 10], work.id)

    const balance = await schedule.getBalance(7)
    const workRow = balance.rows.find((row) => row.category.id === work.id)!
    expect(workRow.actualHours).toBe(3)
    expect(workRow.idealHours).toBe(14)
    expect(balance.avgSleepMinutes).toBe(480)
    expect(balance.coveragePct).toBeGreaterThan(0)
  })
})

describe('the dashboard insight', () => {
  // A Wednesday: this week is Monday 9 to today.
  const today = '2026-11-11'

  it("reads this week's awake hours by category and the last seven nights against the seven before", async () => {
    const storage = createMemoryStorage()
    const schedule = createScheduleService(storage)
    const [, deep, leisure] = await schedule.listCategories()
    const gym = await schedule.createCategory({ name: 'Gym' })
    await schedule.paintSlots('2026-11-09', [9, 10, 11, 12], deep.id)
    await schedule.paintSlots('2026-11-09', [18], gym.id)
    await schedule.paintSlots('2026-11-10', [9, 10], deep.id)
    await schedule.paintSlots('2026-11-10', [20, 21], leisure.id)
    // Last week's Sunday is not this week.
    await schedule.paintSlots('2026-11-08', [9], deep.id)
    // An archived category keeps its hours; paint whose category is gone has none to show.
    await schedule.archiveCategory(gym.id)
    await schedule.setSleep(today, { sleepStart: '23:00', sleepEnd: '07:00' })
    await schedule.setSleep('2026-11-10', { sleepStart: '23:30', sleepEnd: '06:30' })
    await schedule.setSleep('2026-11-05', { sleepStart: '22:00', sleepEnd: '06:00' })
    await schedule.setSleep('2026-11-01', { sleepStart: '00:00', sleepEnd: '06:00' })
    const days = storage.store<ScheduleDay>(SCHEDULE_DAYS_COLLECTION)
    const wednesday = (await days.getById(today))!
    await days.update(today, { slots: wednesday.slots.map((slot, hour) => (hour === 12 ? 'missing' : slot)) })

    const insight = await schedule.getInsight({ today })
    expect(insight.weekStart).toBe('2026-11-09')
    expect(insight.hours.map(({ category, hours }) => [category.name, hours])).toEqual([
      ['Deep work', 6],
      ['Leisure', 2],
      ['Gym', 1],
    ])
    expect(insight.awakeHours).toBe(9)
    expect(insight.nights.map((night) => night.date)).toEqual([
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
      '2026-11-08',
      '2026-11-09',
      '2026-11-10',
      today,
    ])
    const unlogged = [undefined, undefined, undefined, undefined]
    expect(insight.nights.map((night) => night.minutes)).toEqual([480, ...unlogged, 420, 480])
    expect(insight.avgSleepMinutes).toBe(460)
    expect(insight.previousAvgSleepMinutes).toBe(360)
  })

  it('is empty-safe with nothing logged', async () => {
    const insight = await service().getInsight({ today })
    expect(insight).toMatchObject({ hours: [], awakeHours: 0, avgSleepMinutes: undefined })
    expect(insight.previousAvgSleepMinutes).toBeUndefined()
    expect(insight.nights.every((night) => night.minutes === undefined)).toBe(true)
  })
})

describe('widget overview', () => {
  it('counts logged hours and finds the dominant awake color', async () => {
    const schedule = service()
    const [, work, leisure] = await schedule.listCategories()
    const today = todayKey()
    await schedule.setSleep(today, { sleepStart: '23:00', sleepEnd: '07:00' })
    await schedule.paintSlots(today, [9, 10, 11], work.id)
    await schedule.paintSlots(today, [20], leisure.id)
    const overview = await schedule.getWidgetOverview()
    expect(overview.loggedHours).toBe(12) // 8 sleep cells + 4 painted
    expect(overview.sleepMinutes).toBe(480)
    expect(overview.dominantColor).toBe(work.color) // sleep never dominates
  })

  it('leaves out paint whose category is gone, as it draws: empty', async () => {
    const storage = createMemoryStorage()
    const schedule = createScheduleService(storage)
    const [, work] = await schedule.listCategories()
    const today = todayKey()
    await schedule.paintSlots(today, [9, 10], work.id)
    // A delete on another device merged with a paint here: an id no category has.
    const slots = (await schedule.getDay(today)).slots.map((slot, hour) => (hour === 14 ? 'deleted-elsewhere' : slot))
    await storage.store<ScheduleDay>(SCHEDULE_DAYS_COLLECTION).update(today, { slots })
    expect((await schedule.getWidgetOverview()).loggedHours).toBe(2)
    expect((await schedule.getBalance(1)).coveragePct).toBe(Math.round((2 / 24) * 100))
  })
})

describe('time math', () => {
  it('handles overnight and same-day ranges and bad input', () => {
    expect(sleepMinutes('23:30', '07:00')).toBe(450)
    expect(sleepMinutes('01:00', '09:00')).toBe(480)
    expect(sleepMinutes('22:00', '22:00')).toBe(0)
    expect(sleepMinutes('25:00', '07:00')).toBeUndefined()
    expect(sleepMinutes('nope', '07:00')).toBeUndefined()
  })

  it('majority-of-hour coverage, both sides of midnight', () => {
    expect(sleepHoursOnDate('23:00', '07:00')).toEqual([0, 1, 2, 3, 4, 5, 6, 23])
    // 23:30 covers only half of hour 23 — not a majority.
    expect(sleepHoursOnDate('23:30', '07:00')).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(sleepHoursOnDate('13:00', '14:00')).toEqual([13])
    expect(sleepHoursOnDate('bad', '07:00')).toEqual([])
  })

  it('reads durations as hours and minutes', () => {
    expect(formatDuration(450)).toBe('7h 30m')
    expect(formatDuration(480)).toBe('8h')
    expect(formatDuration(45)).toBe('45m')
    expect(formatDuration(0)).toBe('0m')
    expect(formatDuration(-90)).toBe('1h 30m')
  })

  it('labels hours as clock time', () => {
    expect(formatHour(0)).toBe('12 AM')
    expect(formatHour(9)).toBe('9 AM')
    expect(formatHour(12)).toBe('12 PM')
    expect(formatHour(23)).toBe('11 PM')
  })
})
