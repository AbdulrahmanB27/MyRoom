import { useEffect } from 'react'
import { createSettingsService } from '../settings/settingsService'
import type { BaseEntity, StorageInterface } from '../types'

/**
 * One-time boot migrations, flagged in the settings scope 'migrations'
 * so each runs exactly once per dataset (the flag travels with exports).
 * Collection names and shapes are pinned here as plain strings/types —
 * migrations describe data as it was, so core never imports module
 * internals (and modules can evolve without breaking old migrations).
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

interface SleepCategoryRecord extends BaseEntity {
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

  const categories = storage.store<SleepCategoryRecord>('schedule.categories')
  let sleep = (await categories.list({ includeArchived: true })).find((category) => category.system === 'sleep')
  sleep ??= await categories.create({ name: 'Sleep', color: '#5c6199', system: 'sleep' })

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
    else await days.create({ date: log.date, ...patch })
  }
}

/** Runs every pending migration once. Cheap when already done. */
export async function runBootMigrations(storage: StorageInterface): Promise<void> {
  const settings = createSettingsService(storage)
  const done = await settings.getScoped(MIGRATIONS_SCOPE, {})
  if (done.sleepToSchedule === true) return
  await migrateSleepToSchedule(storage)
  await settings.updateScoped(MIGRATIONS_SCOPE, { sleepToSchedule: true })
}

/** Fire-and-forget boot migrations; mounted by RuntimeProvider. */
export function useBootMigrations(storage: StorageInterface): void {
  useEffect(() => {
    runBootMigrations(storage).catch((error) => {
      console.error('boot migration failed', error)
    })
  }, [storage])
}
