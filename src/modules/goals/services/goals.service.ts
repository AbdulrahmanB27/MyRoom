import type { StorageInterface } from '@/core/types'
import { createGoalsRepository } from '../storage/goals.repository'

/** Goals business logic. Placeholder surface until Phase 5. */
export function createGoalsService(storage: StorageInterface) {
  const repository = createGoalsRepository(storage)
  return {
    countActive: repository.countActive,
  }
}
