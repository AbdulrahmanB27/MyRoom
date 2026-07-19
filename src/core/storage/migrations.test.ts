import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { runBootMigrations } from './migrations'

interface AnyRecord {
  id: string
  userId: string
  createdAt: string
  updatedAt: string
  archived: boolean
  [key: string]: unknown
}

describe('sleep → schedule migration', () => {
  it('copies day-log sleep onto schedule days and paints the hours', async () => {
    const storage = createMemoryStorage()
    const dayLogs = storage.store<AnyRecord>('habits.day-logs')
    await dayLogs.create({ date: '2026-07-01', dayColor: 'green', sleepStart: '23:00', sleepEnd: '07:00', sleepQuality: 4 })
    await dayLogs.create({ date: '2026-07-02', note: 'no sleep logged' })

    await runBootMigrations(storage)

    const categories = await storage.store<AnyRecord>('schedule.categories').list({ includeArchived: true })
    const sleep = categories.find((category) => category.system === 'sleep')!
    expect(sleep).toBeDefined()

    const days = await storage.store<AnyRecord>('schedule.days').list({})
    expect(days).toHaveLength(1)
    const day = days[0]
    expect(day.date).toBe('2026-07-01')
    expect(day.sleepStart).toBe('23:00')
    expect(day.sleepQuality).toBe(4)
    const slots = day.slots as (string | null)[]
    expect(slots[3]).toBe(sleep.id)
    expect(slots[23]).toBe(sleep.id)
    expect(slots[12]).toBeNull()
  })

  it('runs once: a re-run never duplicates or overwrites', async () => {
    const storage = createMemoryStorage()
    const dayLogs = storage.store<AnyRecord>('habits.day-logs')
    await dayLogs.create({ date: '2026-07-01', sleepStart: '23:00', sleepEnd: '07:00' })
    await runBootMigrations(storage)
    // Later data added after the migration must never be re-touched.
    await dayLogs.create({ date: '2026-07-03', sleepStart: '22:00', sleepEnd: '06:00' })
    await runBootMigrations(storage)
    const days = await storage.store<AnyRecord>('schedule.days').list({})
    expect(days).toHaveLength(1)
  })

  it('leaves schedule days that already carry sleep untouched', async () => {
    const storage = createMemoryStorage()
    await storage.store<AnyRecord>('habits.day-logs').create({ date: '2026-07-01', sleepStart: '23:00', sleepEnd: '07:00' })
    await storage
      .store<AnyRecord>('schedule.days')
      .create({ date: '2026-07-01', slots: Array.from({ length: 24 }, () => null), sleepStart: '01:00', sleepEnd: '09:00' })
    await runBootMigrations(storage)
    const days = await storage.store<AnyRecord>('schedule.days').list({})
    expect(days).toHaveLength(1)
    expect(days[0].sleepStart).toBe('01:00')
  })

  it('is a no-op on empty datasets', async () => {
    const storage = createMemoryStorage()
    await runBootMigrations(storage)
    expect(await storage.store<AnyRecord>('schedule.days').list({})).toHaveLength(0)
    // The flag still lands so future boots skip the scan.
    const settings = await storage.store<AnyRecord>('core.settings').list({ filter: { scope: 'migrations' } })
    expect(settings).toHaveLength(1)
  })
})
