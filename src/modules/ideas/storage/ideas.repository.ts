import type { StorageInterface } from '@/core/types'
import { IDEAS_COLLECTION, type Idea } from '../schema'

/** Translates Ideas needs into shared storage calls. Grows in Phase 2. */
export function createIdeasRepository(storage: StorageInterface) {
  const ideas = storage.store<Idea>(IDEAS_COLLECTION)
  return {
    listActive: () => ideas.list(),
    countActive: async () => (await ideas.list()).length,
  }
}
