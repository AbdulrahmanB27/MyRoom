import type { StorageInterface } from '@/core/types'
import { QUOTES_COLLECTION, type Quote } from '../schema'

/** Translates Quotes needs into shared storage calls. Grows in Phase 6. */
export function createQuotesRepository(storage: StorageInterface) {
  const quotes = storage.store<Quote>(QUOTES_COLLECTION)
  return {
    listAll: () => quotes.list(),
    countAll: async () => (await quotes.list()).length,
  }
}
