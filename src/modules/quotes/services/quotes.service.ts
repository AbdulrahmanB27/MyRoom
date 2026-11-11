import { removeLinksFor } from '@/core/links/linkService'
import { todayKey } from '@/core/utils/dates'
import { normalizeTags } from '@/core/utils/tags'
import type { StorageInterface } from '@/core/types'
import { createQuotesRepository } from '../storage/quotes.repository'
import type { Quote } from '../schema'

export type QuotesView = 'library' | 'favorites' | 'archived'
export type QuoteSort = 'newest' | 'oldest' | 'updated' | 'author'

export interface QuoteListOptions {
  view: QuotesView
  search?: string
  theme?: string
  occasion?: string
  tag?: string
  sort?: QuoteSort
}

export interface ThemeGroup {
  theme: string
  count: number
}

export interface QuotesWidgetOverview {
  totalCount: number
  surfaced?: Quote
}

function matchesView(quote: Quote, view: QuotesView): boolean {
  switch (view) {
    case 'library':
      return !quote.archived
    case 'favorites':
      return !quote.archived && quote.favorite
    case 'archived':
      return quote.archived
  }
}

function matchesSearch(quote: Quote, text: string): boolean {
  const needle = text.trim().toLowerCase()
  if (!needle) return true
  return [quote.text, quote.author, quote.source, quote.theme, quote.occasion, quote.tags.join(' ')]
    .join('\n')
    .toLowerCase()
    .includes(needle)
}

function compare(sort: QuoteSort): (a: Quote, b: Quote) => number {
  switch (sort) {
    case 'newest':
      return (a, b) => b.createdAt.localeCompare(a.createdAt)
    case 'oldest':
      return (a, b) => a.createdAt.localeCompare(b.createdAt)
    case 'updated':
      return (a, b) => b.updatedAt.localeCompare(a.updatedAt)
    case 'author':
      return (a, b) => (a.author || '￿').localeCompare(b.author || '￿') || b.createdAt.localeCompare(a.createdAt)
  }
}

/** Quotes business logic: a searchable library with random surfacing. */
export function createQuotesService(storage: StorageInterface) {
  const repository = createQuotesRepository(storage)

  async function listQuotes(options: QuoteListOptions): Promise<Quote[]> {
    const all = await repository.listQuotes(options.view === 'archived')
    return all
      .filter((quote) => matchesView(quote, options.view))
      .filter((quote) => !options.theme || quote.theme === options.theme)
      .filter((quote) => !options.occasion || quote.occasion === options.occasion)
      .filter(
        (quote) => !options.tag || quote.tags.some((tag) => tag.toLowerCase() === options.tag!.toLowerCase()),
      )
      .filter((quote) => matchesSearch(quote, options.search ?? ''))
      .sort(compare(options.sort ?? 'newest'))
  }

  return {
    listQuotes,
    getQuote: repository.getQuote,

    /** Quick save: the text is enough; attribution welcome. */
    async captureQuote(input: { text: string; author?: string }): Promise<Quote> {
      const text = input.text.trim()
      if (!text) throw new Error('a quote needs its words')
      return repository.createQuote({
        text,
        author: input.author?.trim() ?? '',
        source: '',
        theme: '',
        occasion: '',
        tags: [],
        favorite: false,
        pinned: false,
      })
    },

    async updateQuote(
      id: string,
      patch: Partial<Pick<Quote, 'text' | 'author' | 'source' | 'theme' | 'occasion' | 'tags'>>,
    ): Promise<Quote> {
      const clean = { ...patch }
      if (clean.text !== undefined) {
        const text = clean.text.trim()
        if (!text) throw new Error('a quote needs its words')
        clean.text = text
      }
      for (const field of ['author', 'source', 'theme', 'occasion'] as const) {
        if (clean[field] !== undefined) clean[field] = clean[field]!.trim()
      }
      if (clean.tags !== undefined) clean.tags = normalizeTags(clean.tags)
      return repository.updateQuote(id, clean)
    },

    async toggleFavorite(id: string): Promise<Quote> {
      const quote = await repository.getQuote(id)
      if (!quote) throw new Error(`quote not found: ${id}`)
      return repository.updateQuote(id, { favorite: !quote.favorite })
    },
    /** Favorite or not, outright — an Undo puts back what it saw, whatever happened in between. */
    setFavorite: (id: string, favorite: boolean) => repository.updateQuote(id, { favorite }),

    /** The board holds one pinned quote: pinning replaces the previous pin. */
    async togglePinned(id: string): Promise<Quote> {
      const quote = await repository.getQuote(id)
      if (!quote) throw new Error(`quote not found: ${id}`)
      if (!quote.pinned) {
        const others = (await repository.listQuotes(true)).filter((other) => other.pinned && other.id !== id)
        for (const other of others) await repository.updateQuote(other.id, { pinned: false })
      }
      return repository.updateQuote(id, { pinned: !quote.pinned })
    },

    /** `archivedAt` puts an undone restore back on the day it was first archived. */
    archiveQuote: (id: string, archivedAt?: string) => repository.archiveQuote(id, true, archivedAt),
    restoreQuote: (id: string) => repository.archiveQuote(id, false),
    /** Permanent, archived or not, and its links with it. The UI asks first (deleteQuoteAsked). */
    async deleteQuote(id: string): Promise<void> {
      await repository.deleteQuote(id)
      await removeLinksFor(storage, 'quotes', [id])
    },

    /** Non-archived quotes grouped by theme; unthemed collected last. */
    async themeGroups(): Promise<ThemeGroup[]> {
      const quotes = await repository.listQuotes(false)
      const counts = new Map<string, number>()
      for (const quote of quotes) {
        const theme = quote.theme || ''
        counts.set(theme, (counts.get(theme) ?? 0) + 1)
      }
      const named = [...counts.entries()]
        .filter(([theme]) => theme)
        .map(([theme, count]) => ({ theme, count }))
        .sort((a, b) => a.theme.localeCompare(b.theme))
      const unthemed = counts.get('')
      return unthemed ? [...named, { theme: '', count: unthemed }] : named
    },

    async listThemes(): Promise<string[]> {
      return (await this.themeGroups()).map((group) => group.theme).filter(Boolean)
    },
    async listOccasions(): Promise<string[]> {
      const quotes = await repository.listQuotes(false)
      return [...new Set(quotes.map((quote) => quote.occasion).filter(Boolean))].sort()
    },
    async listTags(): Promise<string[]> {
      const quotes = await repository.listQuotes(true)
      return [...new Set(quotes.flatMap((quote) => quote.tags))].sort()
    },

    /**
     * Random surfacing — a core feature, not a gimmick. Excluding the
     * current quote guarantees "another" actually changes when possible.
     */
    async randomQuote(excludeId?: string, theme?: string): Promise<Quote | undefined> {
      const pool = (await repository.listQuotes(false)).filter((quote) => !theme || quote.theme === theme)
      if (pool.length === 0) return undefined
      const candidates = pool.length > 1 ? pool.filter((quote) => quote.id !== excludeId) : pool
      return candidates[Math.floor(Math.random() * candidates.length)]
    },

    /**
     * A pinned quote always holds the board. Otherwise 'daily' picks
     * deterministically from the local date (one quote all day) and
     * 'random' picks fresh every call.
     */
    async getWidgetOverview(mode: 'random' | 'daily' = 'daily'): Promise<QuotesWidgetOverview> {
      const quotes = await repository.listQuotes(false)
      if (quotes.length === 0) return { totalCount: 0 }
      const pinned = quotes.find((quote) => quote.pinned)
      if (pinned) return { totalCount: quotes.length, surfaced: pinned }
      let index: number
      if (mode === 'daily') {
        const seed = [...todayKey()].reduce((sum, char) => sum * 31 + char.charCodeAt(0), 7)
        index = Math.abs(seed) % quotes.length
      } else {
        index = Math.floor(Math.random() * quotes.length)
      }
      return { totalCount: quotes.length, surfaced: quotes[index] }
    },
  }
}

export type QuotesService = ReturnType<typeof createQuotesService>
