import type { StorageInterface } from '@/core/types'
import { createIdeasRepository } from '../storage/ideas.repository'

/** Ideas business logic. Placeholder surface until Phase 2. */
export function createIdeasService(storage: StorageInterface) {
  const repository = createIdeasRepository(storage)
  return {
    countActive: repository.countActive,
  }
}
