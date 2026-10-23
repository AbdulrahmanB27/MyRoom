import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createSettingsService } from '../settings/settingsService'
import type { StorageInterface } from '../types'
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

  it('converges when two boots run at once', async () => {
    const storage = createMemoryStorage()
    await storage.store<AnyRecord>('habits.day-logs').create({ date: '2026-07-01', sleepStart: '23:00', sleepEnd: '07:00' })
    // A second surface on the same dataset (the wallpaper beside the window):
    // its own storage object, so only fixed ids — not single-flight — can save it.
    const otherSurface: StorageInterface = { ...storage }
    await Promise.all([
      runBootMigrations(storage),
      runBootMigrations(storage), // StrictMode runs the boot effect twice
      runBootMigrations(otherSurface),
    ])
    const markers = await storage.store<AnyRecord>('core.settings').list({ filter: { scope: 'migrations' } })
    expect(markers).toHaveLength(1)
    const categories = await storage.store<AnyRecord>('schedule.categories').list({ includeArchived: true })
    expect(categories.filter((category) => category.system === 'sleep')).toHaveLength(1)
    expect(await storage.store<AnyRecord>('schedule.days').list({})).toHaveLength(1)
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

describe('folding copies left by racing seeds (pre 2026-10-08)', () => {
  const slotsWith = (painted: Record<number, string>) =>
    Array.from({ length: 24 }, (_, hour) => painted[hour] ?? null)

  /** Two surfaces that each seeded Schedule's defaults: [sleep, work, leisure] × 2, the second set newer. */
  async function seededTwice(storage: StorageInterface): Promise<AnyRecord[]> {
    const categories = storage.store<AnyRecord>('schedule.categories')
    const made: AnyRecord[] = []
    for (let surface = 0; surface < 2; surface++) {
      made.push(await categories.create({ name: 'Sleep', color: '#5c6199', system: 'sleep' }))
      made.push(await categories.create({ name: 'Deep work', color: '#40767f' }))
      made.push(await categories.create({ name: 'Leisure', color: '#a8770e' }))
    }
    return made
  }

  it('folds each set of copies into one and repoints painted hours', async () => {
    const storage = createMemoryStorage()
    const [sleepA, workA, leisureA, sleepB, workB, leisureB] = await seededTwice(storage)
    await storage
      .store<AnyRecord>('schedule.days')
      .create({ date: '2026-10-01', slots: slotsWith({ 1: sleepA.id, 2: sleepB.id, 9: workA.id, 10: workB.id }) })
    await storage.store<AnyRecord>('schedule.templates').create({ dayType: 'weekday', slots: slotsWith({ 18: leisureA.id }) })

    await runBootMigrations(storage)

    const kept = await storage.store<AnyRecord>('schedule.categories').list({ includeArchived: true })
    expect(kept.map((category) => category.id).sort()).toEqual([sleepB.id, workB.id, leisureB.id].sort())
    const [day] = await storage.store<AnyRecord>('schedule.days').list({})
    expect(day.slots).toEqual(slotsWith({ 1: sleepB.id, 2: sleepB.id, 9: workB.id, 10: workB.id }))
    const [template] = await storage.store<AnyRecord>('schedule.templates').list({})
    expect(template.slots).toEqual(slotsWith({ 18: leisureB.id }))
  })

  it('keeps the copy the user kept active and leaves edited copies alone', async () => {
    const storage = createMemoryStorage()
    const categories = storage.store<AnyRecord>('schedule.categories')
    const [, workA, leisureA, sleepB, workB, leisureB] = await seededTwice(storage)
    await categories.archive(leisureB.id) // the user hid the copy they saw
    await categories.update(workA.id, { name: 'Study' }) // …and made the other one their own

    await runBootMigrations(storage)

    const kept = await categories.list({ includeArchived: true })
    expect(kept.map((category) => category.id).sort()).toEqual([workA.id, leisureA.id, sleepB.id, workB.id].sort())
  })

  it('drops inert settings copies, keeping the record every read already uses', async () => {
    const storage = createMemoryStorage()
    const records = storage.store<AnyRecord>('core.settings')
    await records.create({ scope: 'migrations', values: { sleepToSchedule: true } })
    await records.create({ scope: 'migrations', values: { sleepToSchedule: true } })
    await records.create({ scope: 'app', values: { theme: 'light' } })
    const app = await records.create({ scope: 'app', values: { theme: 'dark' } })
    const before = await createSettingsService(storage).getAppSettings()
    expect(before.theme).toBe('dark')

    await runBootMigrations(storage)

    const left = await records.list()
    // 'room' too: an older dataset that never saved its room keeps the illustrated one (keepIllustratedRoom).
    expect(left.map((record) => record.scope).sort()).toEqual(['app', 'migrations', 'room'])
    expect(left.find((record) => record.scope === 'app')?.id).toBe(app.id)
    expect(await createSettingsService(storage).getAppSettings()).toEqual(before)
    // The surviving marker carries every flag, so the next boot skips all of it.
    const done = await createSettingsService(storage).getScoped('migrations', {})
    expect(done).toEqual({
      sleepToSchedule: true,
      foldScheduleSeedCopies: true,
      foldSettingsCopies: true,
      keepIllustratedRoom: true,
    })
  })

  it('changes nothing when it runs again (the marker lost, or another surface)', async () => {
    const storage = createMemoryStorage()
    const [sleepA] = await seededTwice(storage)
    await storage.store<AnyRecord>('schedule.days').create({ date: '2026-10-01', slots: slotsWith({ 3: sleepA.id }) })
    await runBootMigrations(storage)
    const data = ['schedule.categories', 'schedule.days', 'schedule.templates']
    const once = (await storage.exportData(data)).collections

    const settings = storage.store<AnyRecord>('core.settings')
    for (const marker of await settings.list({ filter: { scope: 'migrations' } })) await settings.delete(marker.id)
    await runBootMigrations(storage)

    expect((await storage.exportData(data)).collections).toEqual(once)
  })
})
