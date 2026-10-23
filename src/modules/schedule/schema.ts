import type { BaseEntity } from '@/core/types'

/**
 * Schedule is a time log, not a calendar: no events, no reminders. A day
 * is 24 hour cells, each painted with a category or left empty —
 * incomplete days are normal, never an error state.
 */

export const HOURS_PER_DAY = 24

/** A paintable activity. One per concept, colored, reusable every day. */
export interface ScheduleCategory extends BaseEntity {
  name: string
  /** Hex accent from SCHEDULE_COLORS (or the sleep indigo). */
  color: string
  /**
   * Platform-known role. 'sleep' marks the one built-in category that
   * sleep times auto-paint; it can be recolored but not removed.
   */
  system?: 'sleep'
}

/**
 * One calendar date's log. `slots[h]` holds the category id painted over
 * clock hour h (0–23) of that literal date, or null for unlogged.
 */
export interface ScheduleDay extends BaseEntity {
  /** Local 'YYYY-MM-DD'. */
  date: string
  slots: (string | null)[]
  /**
   * Last night's sleep, 'HH:MM' clock times (may cross midnight) —
   * carried over from the Habits day tracker when sleep moved here.
   * Stored exactly; also auto-painted into `slots`.
   */
  sleepStart?: string
  sleepEnd?: string
  /** 1–5. */
  sleepQuality?: number
}

export type ScheduleDayType = 'weekday' | 'weekend'

/** The ideal day: one template per day type, painted like a real day. */
export interface ScheduleTemplate extends BaseEntity {
  dayType: ScheduleDayType
  slots: (string | null)[]
}

export const SCHEDULE_COLORS = ['#40767f', '#a8770e', '#41845a', '#3d6cb4', '#7a58b8', '#bb5c52', '#4f8f8b', '#8a6d4f'] as const

/** The built-in sleep category's fixed accent. */
export const SLEEP_COLOR = '#5c6199'

/** What a swatch is called (its label and tip in the colour picker). */
export const SCHEDULE_COLOR_NAMES: Record<string, string> = {
  '#40767f': 'Teal',
  '#a8770e': 'Amber',
  '#41845a': 'Green',
  '#3d6cb4': 'Blue',
  '#7a58b8': 'Purple',
  '#bb5c52': 'Brick',
  '#4f8f8b': 'Sea green',
  '#8a6d4f': 'Walnut',
  [SLEEP_COLOR]: 'Indigo',
}

type SeededCategory = Pick<ScheduleCategory, 'id' | 'name' | 'color' | 'system'>

/**
 * Seeded on first use under fixed ids, so surfaces that seed at the same
 * moment (preview, widget and view; wallpaper and window) rewrite these
 * same records instead of adding copies. Core's boot migration creates
 * Sleep under the same id (src/core/storage/migrations.ts).
 */
export const SEEDED_SLEEP: SeededCategory = { id: 'seed-sleep', name: 'Sleep', color: SLEEP_COLOR, system: 'sleep' }
export const SEEDED_CATEGORIES: SeededCategory[] = [
  SEEDED_SLEEP,
  { id: 'seed-deep-work', name: 'Deep work', color: SCHEDULE_COLORS[0] },
  { id: 'seed-leisure', name: 'Leisure', color: SCHEDULE_COLORS[1] },
]

export const SCHEDULE_CATEGORIES_COLLECTION = 'schedule.categories'
export const SCHEDULE_DAYS_COLLECTION = 'schedule.days'
export const SCHEDULE_TEMPLATES_COLLECTION = 'schedule.templates'

export const emptySlots = (): (string | null)[] => Array.from({ length: HOURS_PER_DAY }, () => null)
