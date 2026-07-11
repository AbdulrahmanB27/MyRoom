import type { BaseEntity } from '@/core/types'

export interface Habit extends BaseEntity {
  name: string
  category: string
  frequency: string
  active: boolean
  color?: string
}

export interface HabitEntry extends BaseEntity {
  habitId: string
  date: string
  value: number | boolean
}

export interface DayLog extends BaseEntity {
  date: string
  dayColor?: string
  sleepStart?: string
  sleepEnd?: string
  sleepQuality?: number
  note?: string
}

export const HABITS_COLLECTION = 'habits.habits'
export const HABIT_ENTRIES_COLLECTION = 'habits.entries'
export const DAY_LOGS_COLLECTION = 'habits.day-logs'
