import type { StorageInterface } from '@/core/types'
import { HABITS_COLLECTION, type Habit } from '../schema'

/** Translates Habits needs into shared storage calls. Grows in Phase 3. */
export function createHabitsRepository(storage: StorageInterface) {
  const habits = storage.store<Habit>(HABITS_COLLECTION)
  return {
    listActive: async () => (await habits.list()).filter((habit) => habit.active),
    countActive: async () => (await habits.list()).filter((habit) => habit.active).length,
  }
}
