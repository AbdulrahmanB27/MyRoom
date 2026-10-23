import { useEffect } from 'react'
import { createSettingsService, SETTINGS_COLLECTION } from '../settings/settingsService'
import type { BaseEntity, SettingsRecord, StorageInterface } from '../types'

/**
 * One-time boot migrations, flagged in the settings scope 'migrations'
 * so each runs once per dataset (the flag travels with exports).
 * Collection names and shapes are pinned here as plain strings/types —
 * migrations describe data as it was, so core never imports module
 * internals (and modules can evolve without breaking old migrations).
 *
 * Several surfaces boot against one dataset at once (window, wallpaper,
 * new tab — each its own JS realm), and a flag can be read before
 * another surface writes it. So every migration must be safe to run
 * twice, even concurrently: creates use fixed ids (see CreateOptions),
 * everything else is a no-op once done.
 */

const MIGRATIONS_SCOPE = 'migrations'

/** Habits day-log records as they looked while sleep lived there. */
interface LegacyDayLog extends BaseEntity {
  date: string
  sleepStart?: string
  sleepEnd?: string
  sleepQuality?: number
}

interface ScheduleDayRecord extends BaseEntity {
  date: string
  slots: (string | null)[]
  sleepStart?: string
  sleepEnd?: string
  sleepQuality?: number
}

interface ScheduleCategoryRecord extends BaseEntity {
  name: string
  color: string
  system?: 'sleep'
}

const HOURS = 24

/** Majority-of-hour cells a sleep range covers (same rule the module uses). */
function sleepHours(sleepStart: string, sleepEnd: string): number[] {
  const parse = (value: string): number | undefined => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
    if (!match) return undefined
    const hours = Number(match[1])
    const minutes = Number(match[2])
    if (hours > 23 || minutes > 59) return undefined
    return hours * 60 + minutes
  }
  const start = parse(sleepStart)
  const end = parse(sleepEnd)
  if (start === undefined || end === undefined || start === end) return []
  const asleepAt = (minute: number) => (start < end ? minute >= start && minute < end : minute >= start || minute < end)
  const covered: number[] = []
  for (let h = 0; h < HOURS; h++) {
    let asleep = 0
    for (let m = 0; m < 60; m++) {
      if (asleepAt(h * 60 + m)) asleep++
    }
    if (asleep > 30) covered.push(h)
  }
  return covered
}

/**
 * Sleep moved from the Habits day tracker to the Schedule module
 * (2026-07-19): copy the times onto schedule day records and paint the
 * sleep hours. Old day-log records keep their (now dormant) fields.
 */
async function migrateSleepToSchedule(storage: StorageInterface): Promise<void> {
  const dayLogs = await storage.store<LegacyDayLog>('habits.day-logs').list({ includeArchived: true })
  const withSleep = dayLogs.filter((log) => log.sleepStart || log.sleepEnd || log.sleepQuality)
  if (withSleep.length === 0) return

  const categories = storage.store<ScheduleCategoryRecord>('schedule.categories')
  let sleep = (await categories.list({ includeArchived: true })).find((category) => category.system === 'sleep')
  // Schedule seeds its Sleep under this id too, so a first load racing this lands on one Sleep.
  sleep ??= await categories.create({ name: 'Sleep', color: '#5c6199', system: 'sleep' }, { id: 'seed-sleep' })

  const days = storage.store<ScheduleDayRecord>('schedule.days')
  const existing = new Map((await days.list({ includeArchived: true })).map((day) => [day.date, day]))
  for (const log of withSleep) {
    const target = existing.get(log.date)
    // A schedule day that already carries sleep info wins over legacy data.
    if (target?.sleepStart || target?.sleepEnd) continue
    const slots: (string | null)[] = Array.from({ length: HOURS }, (_, h) => target?.slots?.[h] ?? null)
    if (log.sleepStart && log.sleepEnd) {
      for (const hour of sleepHours(log.sleepStart, log.sleepEnd)) {
        if (slots[hour] === null) slots[hour] = sleep.id
      }
    }
    const patch = {
      slots,
      sleepStart: log.sleepStart,
      sleepEnd: log.sleepEnd,
      sleepQuality: log.sleepQuality,
    }
    if (target) await days.update(target.id, patch)
    // One day per date, so the date is the id: two surfaces migrating at once write one record.
    else await days.create({ date: log.date, ...patch }, { id: log.date })
  }
}

interface SlotsRecord extends BaseEntity {
  slots: (string | null)[]
}

/** Schedule's starter categories as seeded before they had fixed ids (2026-10-08). */
const SCHEDULE_STARTERS = [
  { name: 'Deep work', color: '#40767f' },
  { name: 'Leisure', color: '#a8770e' },
]

/** The keeper sorts first: a copy the user kept active, then the most recently edited (the Sleep in use). */
const keeperFirst = (a: BaseEntity, b: BaseEntity) =>
  Number(a.archived) - Number(b.archived) || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id)

/**
 * Before seeds had fixed ids (2026-10-08), surfaces loading Schedule at
 * once on a fresh dataset each seeded their own Sleep / Deep work /
 * Leisure. Fold each set of copies into one: Sleep by its system role
 * (there must be exactly one), the others only while name and color are
 * still the seed's — a renamed or recolored copy is the user's own now.
 * Painted hours (days and ideal templates) are repointed before any copy
 * is deleted, so a re-run after an interruption simply finishes the job.
 */
async function foldScheduleSeedCopies(storage: StorageInterface): Promise<void> {
  const categories = storage.store<ScheduleCategoryRecord>('schedule.categories')
  const all = await categories.list({ includeArchived: true })
  const groups = [
    all.filter((category) => category.system === 'sleep'),
    ...SCHEDULE_STARTERS.map((starter) =>
      all.filter((category) => !category.system && category.name === starter.name && category.color === starter.color),
    ),
  ]
  const keeperOf = new Map<string, string>()
  for (const group of groups) {
    if (group.length < 2) continue
    const [keeper, ...copies] = [...group].sort(keeperFirst)
    for (const copy of copies) keeperOf.set(copy.id, keeper.id)
  }
  if (keeperOf.size === 0) return

  for (const collection of ['schedule.days', 'schedule.templates']) {
    const records = storage.store<SlotsRecord>(collection)
    for (const record of await records.list({ includeArchived: true })) {
      if (!record.slots?.some((slot) => slot !== null && keeperOf.has(slot))) continue
      const slots = record.slots.map((slot) => (slot === null ? null : (keeperOf.get(slot) ?? slot)))
      await records.update(record.id, { slots })
    }
  }
  for (const copyId of keeperOf.keys()) await categories.delete(copyId)
}

/**
 * Settings are one record per scope, but before the scope became the id
 * (2026-10-08) two windows writing a scope's first value at once — or a
 * fresh dataset that boots and then merge-imports a backup — left two
 * records for a scope. Reads and writes only ever use the most recently
 * updated one, so the others are inert: drop them, keeping exactly the
 * record the settings service resolves. Nothing a user sees changes.
 */
async function foldSettingsCopies(storage: StorageInterface): Promise<void> {
  const records = storage.store<SettingsRecord>(SETTINGS_COLLECTION)
  const seen = new Set<string>()
  // Same query order as settingsService's lookup: newest update first.
  for (const record of await records.list()) {
    if (seen.has(record.scope)) await records.delete(record.id)
    else seen.add(record.scope)
  }
}

const ROOM_SCOPE = 'room'

/**
 * Since 2026-10-22 a room no one has saved opens clear, on the glass dock
 * (firstRoomConfig in features/room/presets) — the owner's call for a new
 * install only. A dataset that booted before (it had flags here already)
 * and never saved its room has shown the illustrated room all along:
 * record that, so the upgrade leaves it where it was. A brand-new dataset
 * has no flags yet, so its room stays unsaved and opens clear.
 */
async function keepIllustratedRoom(storage: StorageInterface, earlier: Record<string, unknown>): Promise<void> {
  if (Object.keys(earlier).length === 0) return
  const settings = createSettingsService(storage)
  if (Object.keys(await settings.getScoped(ROOM_SCOPE, {})).length > 0) return
  await settings.updateScoped(ROOM_SCOPE, { background: 'room' })
}

/** `earlier` is the 'migrations' scope as this boot found it — empty on a dataset never booted. */
type Migration = (storage: StorageInterface, earlier: Record<string, unknown>) => Promise<void>

/** In order; the key is the flag in the 'migrations' scope. */
const MIGRATIONS: [key: string, migrate: Migration][] = [
  ['sleepToSchedule', migrateSleepToSchedule],
  ['foldScheduleSeedCopies', foldScheduleSeedCopies],
  ['foldSettingsCopies', foldSettingsCopies],
  ['keepIllustratedRoom', keepIllustratedRoom],
]

async function runPending(storage: StorageInterface): Promise<void> {
  const settings = createSettingsService(storage)
  const done = await settings.getScoped(MIGRATIONS_SCOPE, {})
  const ran: Record<string, true> = {}
  try {
    for (const [key, migrate] of MIGRATIONS) {
      if (done[key] === true) continue
      await migrate(storage, done)
      ran[key] = true
    }
  } finally {
    // One write — every settings write makes each open window re-read its settings.
    if (Object.keys(ran).length > 0) await settings.updateScoped(MIGRATIONS_SCOPE, ran)
  }
}

// One run per storage at a time: StrictMode's doubled boot effect and
// sibling providers in this realm share it instead of racing each other.
const running = new WeakMap<StorageInterface, Promise<void>>()

/** Runs every pending migration once. Cheap when already done. */
export function runBootMigrations(storage: StorageInterface): Promise<void> {
  let run = running.get(storage)
  if (!run) {
    run = runPending(storage).finally(() => running.delete(storage))
    running.set(storage, run)
  }
  return run
}

/** Fire-and-forget boot migrations; mounted by RuntimeProvider. */
export function useBootMigrations(storage: StorageInterface): void {
  useEffect(() => {
    runBootMigrations(storage).catch((error) => {
      console.error('boot migration failed', error)
    })
  }, [storage])
}
