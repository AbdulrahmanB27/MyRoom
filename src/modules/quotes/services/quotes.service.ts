import type { StorageInterface } from '@/core/types'
import { createQuotesRepository } from '../storage/quotes.repository'

/** Quotes business logic. Placeholder surface until Phase 6. */
export function createQuotesService(storage: StorageInterface) {
  const repository = createQuotesRepository(storage)
  return {
    countAll: repository.countAll,
  }
}
