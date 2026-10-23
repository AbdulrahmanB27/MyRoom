import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { normalizeTags } from '@/core/utils/tags'
import { createIdeasService } from './services/ideas.service'

function service() {
  return createIdeasService(createMemoryStorage())
}

describe('idea capture', () => {
  it('captures with just text: lands in inbox, unpinned, untagged', async () => {
    const ideas = service()
    const idea = await ideas.captureIdea({ text: '  A solar-powered kettle  ' })
    expect(idea.title).toBe('A solar-powered kettle')
    expect(idea.status).toBe('inbox')
    expect(idea.pinned).toBe(false)
    expect(idea.tags).toEqual([])
    expect(idea.archived).toBe(false)
  })

  it('rejects empty capture', async () => {
    await expect(service().captureIdea({ text: '   ' })).rejects.toThrow('at least a line')
  })

  it('normalizes tags: trims, drops empties, dedupes case-insensitively', () => {
    expect(normalizeTags([' urgent ', 'Urgent', '', 'research', 'RESEARCH '])).toEqual([
      'urgent',
      'research',
    ])
  })
})

describe('idea lifecycle', () => {
  it('completing sets completedAt; reopening clears it', async () => {
    const ideas = service()
    const idea = await ideas.captureIdea({ text: 'Finish the thing' })
    const done = await ideas.setStatus(idea.id, 'completed')
    expect(done.status).toBe('completed')
    expect(done.completedAt).toBeTruthy()
    const reopened = await ideas.setStatus(idea.id, 'active')
    expect(reopened.status).toBe('active')
    expect(reopened.completedAt).toBeUndefined()
    // Undoing the reopen gives the idea its own completion date back.
    const undone = await ideas.setStatus(idea.id, 'completed', done.completedAt)
    expect(undone.completedAt).toBe(done.completedAt)
  })

  it('archive and complete are distinct: archived keeps its status', async () => {
    const ideas = service()
    const idea = await ideas.captureIdea({ text: 'Shelve me' })
    await ideas.setStatus(idea.id, 'active')
    const archived = await ideas.archiveIdea(idea.id)
    expect(archived.archived).toBe(true)
    expect(archived.status).toBe('active')
    const restored = await ideas.restoreIdea(idea.id)
    expect(restored.archived).toBe(false)
    expect(restored.status).toBe('active')
  })

  it('pin toggles without touching status', async () => {
    const ideas = service()
    const idea = await ideas.captureIdea({ text: 'Star me' })
    expect((await ideas.togglePinned(idea.id)).pinned).toBe(true)
    expect((await ideas.togglePinned(idea.id)).pinned).toBe(false)
  })
})

describe('views and filtering', () => {
  async function seed() {
    const ideas = service()
    const inbox = await ideas.captureIdea({ text: 'raw thought' })
    const active = await ideas.captureIdea({ text: 'active engineering idea' })
    await ideas.setStatus(active.id, 'active')
    await ideas.updateIdea(active.id, { category: 'engineering', tags: ['hardware'] })
    const done = await ideas.captureIdea({ text: 'shipped idea' })
    await ideas.setStatus(done.id, 'completed')
    const shelved = await ideas.captureIdea({ text: 'shelved idea' })
    await ideas.archiveIdea(shelved.id)
    const pinned = await ideas.captureIdea({ text: 'crown jewel' })
    await ideas.togglePinned(pinned.id)
    return { ideas, inbox, active, done, shelved, pinned }
  }

  it('inbox shows only non-archived inbox ideas', async () => {
    const { ideas } = await seed()
    const list = await ideas.listIdeas({ view: 'inbox' })
    expect(list.map((i) => i.title).sort()).toEqual(['crown jewel', 'raw thought'])
  })

  it('all shows inbox + active, never completed or archived', async () => {
    const { ideas } = await seed()
    const titles = (await ideas.listIdeas({ view: 'all' })).map((i) => i.title)
    expect(titles).toContain('raw thought')
    expect(titles).toContain('active engineering idea')
    expect(titles).not.toContain('shipped idea')
    expect(titles).not.toContain('shelved idea')
  })

  it('favorites shows pinned; completed and archived views are scoped', async () => {
    const { ideas } = await seed()
    expect((await ideas.listIdeas({ view: 'favorites' })).map((i) => i.title)).toEqual(['crown jewel'])
    expect((await ideas.listIdeas({ view: 'completed' })).map((i) => i.title)).toEqual(['shipped idea'])
    expect((await ideas.listIdeas({ view: 'archived' })).map((i) => i.title)).toEqual(['shelved idea'])
  })

  it('filters by category and tag', async () => {
    const { ideas } = await seed()
    expect((await ideas.listIdeas({ view: 'all', category: 'engineering' }))).toHaveLength(1)
    expect((await ideas.listIdeas({ view: 'all', tag: 'HARDWARE' }))).toHaveLength(1)
    expect((await ideas.listIdeas({ view: 'all', tag: 'nonexistent' }))).toHaveLength(0)
  })

  it('search matches title, notes, details, category, and tags', async () => {
    const { ideas, active } = await seed()
    await ideas.updateIdea(active.id, { details: 'uses a flux capacitor' })
    expect((await ideas.listIdeas({ view: 'all', search: 'FLUX' }))).toHaveLength(1)
    expect((await ideas.listIdeas({ view: 'all', search: 'hardware' }))).toHaveLength(1)
    expect((await ideas.listIdeas({ view: 'all', search: 'engineering' }))).toHaveLength(1)
    expect((await ideas.listIdeas({ view: 'all', search: 'zzz-no-match' }))).toHaveLength(0)
  })

  it('sorts pinned-first when asked', async () => {
    const { ideas } = await seed()
    const list = await ideas.listIdeas({ view: 'all', sort: 'pinned-first' })
    expect(list[0].title).toBe('crown jewel')
  })
})

describe('collections', () => {
  it('creates collections and counts their ideas', async () => {
    const ideas = service()
    const collection = await ideas.createCollection('  Sweet Moment  ')
    expect(collection.name).toBe('Sweet Moment')
    const idea = await ideas.captureIdea({ text: 'belongs somewhere' })
    await ideas.updateIdea(idea.id, { collectionId: collection.id })
    expect(await ideas.collectionCounts()).toEqual({ [collection.id]: 1 })
    expect((await ideas.listIdeas({ view: 'all', collectionId: collection.id }))).toHaveLength(1)
  })

  it('rejects unnamed collections', async () => {
    await expect(service().createCollection('  ')).rejects.toThrow('needs a name')
  })
})

describe('overview and prompts', () => {
  it('overview reports inbox count, active count, latest title', async () => {
    const ideas = service()
    await ideas.captureIdea({ text: 'first' })
    const second = await ideas.captureIdea({ text: 'second' })
    await ideas.setStatus(second.id, 'active')
    const overview = await ideas.getOverview()
    expect(overview.inboxCount).toBe(1)
    // Active means the status, as everywhere else in the module: the inbox idea isn't one.
    expect(overview.activeCount).toBe(1)
    expect(overview.latestTitle).toBe('second')
  })

  it('builds prompts from idea content and rejects unknown templates', async () => {
    const ideas = service()
    const idea = await ideas.captureIdea({ text: 'Solar kettle' })
    await ideas.updateIdea(idea.id, { category: 'hardware', tags: ['energy'] })
    const updated = await ideas.getIdea(idea.id)
    const prompt = ideas.buildPrompt(updated!, 'risks')
    expect(prompt).toContain('Title: Solar kettle')
    expect(prompt).toContain('Category: hardware')
    expect(prompt).toContain('Tags: energy')
    expect(() => ideas.buildPrompt(updated!, 'nope')).toThrow('unknown prompt template')
  })
})
