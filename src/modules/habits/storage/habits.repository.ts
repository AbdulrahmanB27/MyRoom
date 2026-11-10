import type { CreateInput, StorageInterface } from '@/core/types'
import {
  DAY_LOGS_COLLECTION,
  HABIT_ENTRIES_COLLECTION,
  HABITS_COLLECTION,
  type DayLog,
  type Habit,
  type HabitEntry,
} from '../schema'

/** Translates Habits needs into shared storage calls. No business rules. */
export function createHabitsRepository(storage: StorageInterface) {
  const habits = storage.store<Habit>(HABITS_COLLECTION)
  const entries = storage.store<HabitEntry>(HABIT_ENTRIES_COLLECTION)
  const dayLogs = storage.store<DayLog>(DAY_LOGS_COLLECTION)

  return {
    listHabits: (includeArchived = false) =>
      habits.list({ includeArchived, sortBy: 'createdAt', sortDir: 'asc' }),
    getHabit: (id: string) => habits.getById(id),
    createHabit: (input: Pick<Habit, 'name' | 'category' | 'frequency' | 'active' | 'color'>) =>
      habits.create(input),
    updateHabit: (id: string, patch: Partial<Pick<Habit, 'name' | 'category' | 'active' | 'color' | 'orderIndex'>>) =>
      habits.update(id, patch),
    archiveHabit: (id: string, archived = true) => habits.archive(id, archived),
    deleteHabit: (id: string) => habits.delete(id),

    listEntries: () => entries.list(),
    listEntriesByDate: async (date: string) => entries.list({ filter: { date } }),
    listEntriesInRange: async (from: string, to: string) =>
      (await entries.list()).filter((entry) => entry.date >= from && entry.date <= to),
    listEntriesOfHabit: (habitId: string) => entries.list({ filter: { habitId } }),
    findEntry: async (habitId: string, date: string) =>
      (await entries.list({ filter: { habitId, date } }))[0],
    // One entry per habit and day, one log per day: the natural key is the
    // id, so two devices writing the same day (a PC that follows another,
    // offline) make one record that merges, never two (docs/COMPANION.md).
    createEntry: (habitId: string, date: string) => entries.create({ habitId, date, value: true }, { id: `${habitId}@${date}` }),
    deleteEntry: (id: string) => entries.delete(id),

    getDayLog: async (date: string) => (await dayLogs.list({ filter: { date } }))[0],
    listDayLogs: () => dayLogs.list(),
    listDayLogsInRange: async (from: string, to: string) =>
      (await dayLogs.list()).filter((log) => log.date >= from && log.date <= to),
    createDayLog: (input: CreateInput<DayLog>) => dayLogs.create(input, { id: input.date }),
    updateDayLog: (id: string, patch: Partial<Omit<DayLog, 'id' | 'userId' | 'createdAt' | 'date'>>) =>
      dayLogs.update(id, patch),
  }
}

export type HabitsRepository = ReturnType<typeof createHabitsRepository>
