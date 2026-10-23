import type { CreateInput, StorageInterface } from '@/core/types'
import { QUOTES_COLLECTION, type Quote } from '../schema'

/** Translates Quotes needs into shared storage calls. No business rules. */
export function createQuotesRepository(storage: StorageInterface) {
  const quotes = storage.store<Quote>(QUOTES_COLLECTION)
  return {
    listQuotes: (includeArchived = false) => quotes.list({ includeArchived }),
    getQuote: (id: string) => quotes.getById(id),
    createQuote: (input: CreateInput<Quote>) => quotes.create(input),
    updateQuote: (id: string, patch: Partial<Omit<Quote, 'id' | 'userId' | 'createdAt'>>) =>
      quotes.update(id, patch),
    archiveQuote: (id: string, archived = true, archivedAt?: string) => quotes.archive(id, archived, archivedAt),
    deleteQuote: (id: string) => quotes.delete(id),
  }
}

export type QuotesRepository = ReturnType<typeof createQuotesRepository>
