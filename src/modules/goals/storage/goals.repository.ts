import type { StorageInterface } from '@/core/types'
import { GOALS_COLLECTION, type Goal } from '../schema'

/** Translates Goals needs into shared storage calls. Grows in Phase 5. */
export function createGoalsRepository(storage: StorageInterface) {
  const goals = storage.store<Goal>(GOALS_COLLECTION)
  return {
    listActive: async () => (await goals.list()).filter((goal) => goal.status === 'active'),
    countActive: async () => (await goals.list()).filter((goal) => goal.status === 'active').length,
  }
}
