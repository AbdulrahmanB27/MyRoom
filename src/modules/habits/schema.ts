import type { BaseEntity } from '@/core/types'

/** Binary completion is the V1 interaction; richer values come later. */
export interface Habit extends BaseEntity {
  name: string
  category: string
  /** 'daily' in V1; kept as data for future frequencies. */
  frequency: string
  active: boolean
  /** Hex accent from HABIT_COLORS. */
  color: string
  /**
   * Place in the person's own order (drag to reorder; core/utils/manualOrder).
   * Absent until the first drag: such habits follow, oldest first — so a new
   * one lands last.
   */
  orderIndex?: number
}

/** One habit outcome for one local date. Existence means logged. */
export interface HabitEntry extends BaseEntity {
  habitId: string
  /** Local 'YYYY-MM-DD'. */
  date: string
  value: boolean
}

export type DayColor = 'green' | 'red'

/**
 * The overall state of one day: color and note. Sleep moved to the
 * Schedule module (2026-07-19); a core boot migration copied it over,
 * and records from before then may still carry dormant sleep fields.
 */
export interface DayLog extends BaseEntity {
  date: string
  dayColor?: DayColor
  note?: string
}

export const HABIT_COLORS = ['#41845a', '#3d6cb4', '#a8770e', '#7a58b8', '#bb5c52', '#4f8f8b'] as const

/** What each palette colour is called, for its swatch's label and tip. */
export const HABIT_COLOR_NAMES: Record<string, string> = {
  '#41845a': 'Green',
  '#3d6cb4': 'Blue',
  '#a8770e': 'Amber',
  '#7a58b8': 'Purple',
  '#bb5c52': 'Red',
  '#4f8f8b': 'Teal',
}

/**
 * The one CSS color each day color renders as, everywhere it appears: how a
 * day went is a status, so success and danger — never a module's accent.
 */
export const DAY_COLOR_ACCENT: Record<DayColor, string> = {
  green: 'var(--color-success)',
  red: 'var(--color-danger)',
}

/** A day color as words, capitalised as a label ('Green day'). */
export const DAY_COLOR_LABEL: Record<DayColor, string> = {
  green: 'Green day',
  red: 'Red day',
}

export const HABITS_COLLECTION = 'habits.habits'
export const HABIT_ENTRIES_COLLECTION = 'habits.entries'
export const DAY_LOGS_COLLECTION = 'habits.day-logs'
