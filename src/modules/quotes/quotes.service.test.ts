import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createQuotesService } from './services/quotes.service'

function service() {
  return createQuotesService(createMemoryStorage())
}

describe('quote capture and editing', () => {
  it('captures with text and optional author', async () => {
    const quotes = service()
    const quote = await quotes.captureQuote({ text: '  Well begun is half done.  ', author: ' Aristotle ' })
    expect(quote.text).toBe('Well begun is half done.')
    expect(quote.author).toBe('Aristotle')
    expect(quote.favorite).toBe(false)
  })

  it('rejects empty text on capture and edit', async () => {
    const quotes = service()
    await expect(quotes.captureQuote({ text: '  ' })).rejects.toThrow('needs its words')
    const quote = await quotes.captureQuote({ text: 'ok' })
    await expect(quotes.updateQuote(quote.id, { text: '' })).rejects.toThrow('needs its words')
  })

  it('normalizes metadata and tags on edit', async () => {
    const quotes = service()
    const quote = await quotes.captureQuote({ text: 'Trim me' })
    const updated = await quotes.updateQuote(quote.id, {
      theme: ' discipline ',
      occasion: ' hard days ',
      source: ' Meditations ',
      tags: [' stoic ', 'Stoic'],
    })
    expect(updated.theme).toBe('discipline')
    expect(updated.occasion).toBe('hard days')
    expect(updated.source).toBe('Meditations')
    expect(updated.tags).toEqual(['stoic'])
  })
})

describe('views, search, filters', () => {
  async function seed() {
    const quotes = service()
    const a = await quotes.captureQuote({ text: 'Discipline equals freedom.', author: 'Jocko Willink' })
    await quotes.updateQuote(a.id, { theme: 'discipline', tags: ['grit'] })
    await quotes.toggleFavorite(a.id)
    const b = await quotes.captureQuote({ text: 'We suffer more in imagination than in reality.', author: 'Seneca' })
    await quotes.updateQuote(b.id, { theme: 'stoicism', occasion: 'hard days' })
    const c = await quotes.captureQuote({ text: 'Make it work, make it right, make it fast.', author: 'Kent Beck' })
    await quotes.archiveQuote(c.id)
    return { quotes, a, b, c }
  }

  it('library excludes archived; favorites and archived are scoped', async () => {
    const { quotes } = await seed()
    expect(await quotes.listQuotes({ view: 'library' })).toHaveLength(2)
    expect((await quotes.listQuotes({ view: 'favorites' }))[0].author).toBe('Jocko Willink')
    expect((await quotes.listQuotes({ view: 'archived' }))[0].author).toBe('Kent Beck')
  })

  it('searches across text, author, theme, occasion, tags', async () => {
    const { quotes } = await seed()
    expect(await quotes.listQuotes({ view: 'library', search: 'imagination' })).toHaveLength(1)
    expect(await quotes.listQuotes({ view: 'library', search: 'jocko' })).toHaveLength(1)
    expect(await quotes.listQuotes({ view: 'library', search: 'stoicism' })).toHaveLength(1)
    expect(await quotes.listQuotes({ view: 'library', search: 'hard days' })).toHaveLength(1)
    expect(await quotes.listQuotes({ view: 'library', search: 'grit' })).toHaveLength(1)
    expect(await quotes.listQuotes({ view: 'library', search: 'zzz' })).toHaveLength(0)
  })

  it('filters by theme, occasion, tag; sorts by author', async () => {
    const { quotes } = await seed()
    expect(await quotes.listQuotes({ view: 'library', theme: 'discipline' })).toHaveLength(1)
    expect(await quotes.listQuotes({ view: 'library', occasion: 'hard days' })).toHaveLength(1)
    expect(await quotes.listQuotes({ view: 'library', tag: 'GRIT' })).toHaveLength(1)
    const byAuthor = await quotes.listQuotes({ view: 'library', sort: 'author' })
    expect(byAuthor.map((q) => q.author)).toEqual(['Jocko Willink', 'Seneca'])
  })

  it('groups themes with unthemed last', async () => {
    const { quotes } = await seed()
    const extra = await quotes.captureQuote({ text: 'No theme here.' })
    void extra
    const groups = await quotes.themeGroups()
    expect(groups.map((g) => g.theme)).toEqual(['discipline', 'stoicism', ''])
    expect(groups.at(-1)?.count).toBe(1)
  })
})

describe('random surfacing', () => {
  it('is empty-safe, returns the only quote, and excludes the current one', async () => {
    const quotes = service()
    expect(await quotes.randomQuote()).toBeUndefined()
    const only = await quotes.captureQuote({ text: 'Alone.' })
    expect((await quotes.randomQuote(only.id))?.id).toBe(only.id)
    const second = await quotes.captureQuote({ text: 'Company.' })
    for (let i = 0; i < 10; i++) {
      expect((await quotes.randomQuote(only.id))?.id).toBe(second.id)
    }
  })

  it('never surfaces archived quotes and respects a theme', async () => {
    const quotes = service()
    const keep = await quotes.captureQuote({ text: 'Keep me.' })
    await quotes.updateQuote(keep.id, { theme: 'craft' })
    const gone = await quotes.captureQuote({ text: 'Archive me.' })
    await quotes.archiveQuote(gone.id)
    for (let i = 0; i < 10; i++) {
      expect((await quotes.randomQuote())?.id).toBe(keep.id)
      expect((await quotes.randomQuote(undefined, 'craft'))?.id).toBe(keep.id)
    }
    expect(await quotes.randomQuote(undefined, 'nonexistent')).toBeUndefined()
  })

  it('widget overview carries count and a surfaced quote', async () => {
    const quotes = service()
    expect((await quotes.getWidgetOverview()).surfaced).toBeUndefined()
    await quotes.captureQuote({ text: 'Shown somewhere.' })
    const overview = await quotes.getWidgetOverview()
    expect(overview.totalCount).toBe(1)
    expect(overview.surfaced?.text).toBe('Shown somewhere.')
  })

  it('daily mode surfaces the same quote all day', async () => {
    const quotes = service()
    for (let i = 0; i < 8; i++) await quotes.captureQuote({ text: `Quote ${i}` })
    const first = await quotes.getWidgetOverview('daily')
    for (let i = 0; i < 5; i++) {
      expect((await quotes.getWidgetOverview('daily')).surfaced?.id).toBe(first.surfaced?.id)
    }
  })
})

describe('board pinning', () => {
  it('holds one pin at a time — pinning replaces the previous pin', async () => {
    const quotes = service()
    const a = await quotes.captureQuote({ text: 'First on the board.' })
    const b = await quotes.captureQuote({ text: 'Takes the board over.' })
    expect((await quotes.togglePinned(a.id)).pinned).toBe(true)
    expect((await quotes.togglePinned(b.id)).pinned).toBe(true)
    expect((await quotes.getQuote(a.id))?.pinned).toBe(false)
    expect((await quotes.togglePinned(b.id)).pinned).toBe(false)
  })

  it('a pinned quote always holds the board in both surface modes', async () => {
    const quotes = service()
    for (let i = 0; i < 8; i++) await quotes.captureQuote({ text: `Quote ${i}` })
    const star = await quotes.captureQuote({ text: 'The chosen one.' })
    await quotes.togglePinned(star.id)
    for (const mode of ['daily', 'random'] as const) {
      for (let i = 0; i < 5; i++) {
        expect((await quotes.getWidgetOverview(mode)).surfaced?.id).toBe(star.id)
      }
    }
  })

  it('an archived pin leaves the board to the daily rotation', async () => {
    const quotes = service()
    const stay = await quotes.captureQuote({ text: 'Still here.' })
    const gone = await quotes.captureQuote({ text: 'Pinned then archived.' })
    await quotes.togglePinned(gone.id)
    await quotes.archiveQuote(gone.id)
    expect((await quotes.getWidgetOverview()).surfaced?.id).toBe(stay.id)
  })
})
