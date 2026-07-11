import type { StorageInterface } from '@/core/types'
import { createHabitsRepository } from '../storage/habits.repository'

/** Habits business logic. Placeholder surface until Phase 3. */
export function createHabitsService(storage: StorageInterface) {
  const repository = createHabitsRepository(storage)
  return {
    countActive: repository.countActive,
  }
}
