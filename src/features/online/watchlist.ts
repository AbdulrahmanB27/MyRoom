import { announceDataChange, announceLocalDataChange } from '@/core/storage/changeFeed'
import { inTurn } from '@/core/storage/writeQueue'
import type { BaseEntity, StorageInterface } from '@/core/types'
import { addDays, isDateKey, todayKey } from '@/core/utils/dates'

/**
 * The channels and games someone chose to follow, with one sample of their
 * public figures for each day they were looked at. Providers only give the
 * total as it is now, so this is where a trend comes from. Private reports
 * are never written here.
 */
export type Figures = Record<string, number>
export interface Sample {
  day: string
  values: Figures
}
export interface Tracked {
  key: string
  name: string
  samples: Sample[]
}
type Row = BaseEntity & Omit<Tracked, 'key'>

export const MAX_TRACKED = 30
export const MAX_SAMPLES = 400

export const watchCollections = {
  twitch: 'ext-twitch.entries',
  youtube: 'ext-youtube.entries',
  roblox: 'ext-roblox-creator-stats.entries',
} as const

function figures(values: unknown): Figures {
  if (!values || typeof values !== 'object') return {}
  return Object.fromEntries(Object.entries(values).filter(([, value]) => typeof value === 'number' && Number.isFinite(value)))
}

/** Backup contents are untrusted: keep what can be drawn. */
function readRow(row: Row): Tracked | undefined {
  if (typeof row.name !== 'string' || !row.name || !Array.isArray(row.samples)) return
  const samples = row.samples.filter((sample) => sample && isDateKey(sample.day))
    .map(({ day, values }) => ({ day, values: figures(values) }))
    .sort((a, b) => a.day.localeCompare(b.day))
  return { key: row.id, name: row.name.slice(0, 200), samples }
}

export function watchlist(storage: StorageInterface, collection: string) {
  const rows = storage.store<Row>(collection)
  function announce() {
    announceDataChange(collection)
    announceLocalDataChange()
  }
  function withSample(samples: Sample[], values: Figures, day: string) {
    return [...samples.filter((sample) => sample.day !== day), { day, values: figures(values) }]
      .sort((a, b) => a.day.localeCompare(b.day)).slice(-MAX_SAMPLES)
  }
  return {
    async list(): Promise<Tracked[]> {
      const all = await rows.list({ sortBy: 'createdAt', sortDir: 'asc' })
      return all.flatMap((row) => readRow(row) ?? [])
    },
    add(key: string, name: string, values: Figures, day = todayKey()) {
      return inTurn(storage, collection, async () => {
        if (await rows.getById(key)) return
        if ((await rows.list()).length >= MAX_TRACKED) throw new Error(`Stop following one before adding more than ${MAX_TRACKED}.`)
        await rows.create({ name, samples: withSample([], values, day) }, { id: key })
        announce()
      })
    },
    /** Today's figures for whichever of these are followed; the day's latest look wins. */
    record(looks: { key: string; name: string; values: Figures }[], day = todayKey()) {
      return inTurn(storage, collection, async () => {
        let changed = false
        for (const { key, name, values } of looks) {
          const row = await rows.getById(key)
          const kept = row && readRow(row)
          if (!kept) continue
          const samples = withSample(kept.samples, values, day)
          if (name === kept.name && JSON.stringify(samples) === JSON.stringify(kept.samples)) continue
          await rows.update(key, { name, samples })
          changed = true
        }
        if (changed) announce()
      })
    },
    remove(key: string) {
      return inTurn(storage, collection, async () => {
        await rows.delete(key)
        announce()
      })
    },
  }
}

/** How much a figure moved over the last `days`, from the earliest look inside them, or undefined with nothing to compare. */
export function change(samples: Sample[], figure: string, days: number, today = todayKey()) {
  const from = addDays(today, -days)
  const seen = samples.filter((sample) => sample.day >= from && sample.values[figure] !== undefined)
  if (seen.length < 2) return
  return { value: seen[seen.length - 1].values[figure] - seen[0].values[figure], since: seen[0].day }
}
