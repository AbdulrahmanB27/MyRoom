import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { parseDateKey } from '@/core/utils/dates'
import { normalizeTags } from '@/core/utils/tags'
import { FOLDER_COLORS, type Idea } from './schema'
import { capturedPerWeek, createIdeasService, nextFolderColor, weekOf } from './services/ideas.service'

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

describe('folders', () => {
  it('creates folders, files ideas in them, and lists them by name in any case', async () => {
    const ideas = service()
    const folder = await ideas.createCollection('  Sweet Moment  ')
    expect(folder.name).toBe('Sweet Moment')
    await ideas.createCollection('apps')
    const idea = await ideas.captureIdea({ text: 'belongs somewhere' })
    await ideas.updateIdea(idea.id, { collectionId: folder.id })
    expect(await ideas.listIdeas({ view: 'all', collectionId: folder.id })).toHaveLength(1)
    expect((await ideas.listCollections()).map((one) => one.name)).toEqual(['apps', 'Sweet Moment'])
  })

  it('rejects a blank name, on making one and on renaming', async () => {
    const ideas = service()
    await expect(ideas.createCollection('  ')).rejects.toThrow('needs a name')
    const folder = await ideas.createCollection('Writing')
    await expect(ideas.updateCollection(folder.id, { name: ' ' })).rejects.toThrow('needs a name')
  })

  it('gives each new folder a colour no folder wears yet, then the least worn; renames and recolours', async () => {
    const ideas = service()
    const colours = []
    for (let i = 0; i < FOLDER_COLORS.length + 1; i += 1) colours.push((await ideas.createCollection(`f${i}`)).color)
    expect(colours.slice(0, -1)).toEqual(FOLDER_COLORS.map((color) => color.value))
    expect(colours.at(-1)).toBe(FOLDER_COLORS[0].value)
    expect(nextFolderColor([FOLDER_COLORS[0].value.toUpperCase()])).toBe(FOLDER_COLORS[1].value)
    const [first] = await ideas.listCollections()
    expect(await ideas.updateCollection(first.id, { name: ' Recipes ', color: '#123456' })).toMatchObject({
      name: 'Recipes',
      color: '#123456',
    })
  })

  it('deleting one keeps its ideas without a folder — or takes them all with it', async () => {
    const ideas = service()
    const writing = await ideas.createCollection('Writing')
    const kitchen = await ideas.createCollection('Kitchen')
    const open = await ideas.captureIdea({ text: 'open', collectionId: writing.id })
    const done = await ideas.captureIdea({ text: 'done', collectionId: writing.id })
    await ideas.setStatus(done.id, 'completed')
    const shelved = await ideas.captureIdea({ text: 'shelved', collectionId: writing.id })
    await ideas.archiveIdea(shelved.id)
    const elsewhere = await ideas.captureIdea({ text: 'elsewhere', collectionId: kitchen.id })
    expect(await ideas.countInCollection(writing.id)).toBe(3)

    await ideas.deleteCollection(writing.id, { withIdeas: false })
    expect(await ideas.getCollection(writing.id)).toBeUndefined()
    for (const id of [open.id, done.id, shelved.id]) expect((await ideas.getIdea(id))?.collectionId).toBeUndefined()
    expect((await ideas.getIdea(elsewhere.id))?.collectionId).toBe(kitchen.id)

    await ideas.deleteCollection(kitchen.id, { withIdeas: true })
    expect(await ideas.getIdea(elsewhere.id)).toBeUndefined()
    expect(await ideas.getIdea(open.id)).toBeDefined()
  })

  it("files a capture by '#Folder name' and takes the token out of the title", async () => {
    const ideas = service()
    const kitchen = await ideas.createCollection('Kitchen experiments')
    expect(await ideas.captureIdea({ text: 'Miso brownies #kitchen experiments' })).toMatchObject({
      title: 'Miso brownies',
      collectionId: kitchen.id,
    })
    const plain = await ideas.captureIdea({ text: 'Ticket #12 idea' })
    expect(plain.title).toBe('Ticket #12 idea')
    expect(plain.collectionId).toBeUndefined()
  })

  it('deletes any idea for good, archived or not', async () => {
    const ideas = service()
    const idea = await ideas.captureIdea({ text: 'gone' })
    await ideas.deleteIdea(idea.id)
    expect(await ideas.getIdea(idea.id)).toBeUndefined()
  })
})

describe('dashboard insight', () => {
  const at = (key: string, hour = 12) => {
    const date = parseDateKey(key)
    date.setHours(hour)
    return date.toISOString()
  }
  const captured = (id: string, key: string, extra: Partial<Idea> = {}): Idea => ({
    id,
    userId: 'u',
    createdAt: at(key),
    updatedAt: at(key),
    archived: false,
    title: id,
    quickNote: '',
    details: '',
    category: '',
    tags: [],
    status: 'inbox',
    pinned: false,
    ...extra,
  })

  it('weeks start on Monday (or Sunday when asked)', () => {
    // 2026-11-10 is a Tuesday.
    expect(weekOf('2026-11-10')).toBe('2026-11-09')
    expect(weekOf('2026-11-09')).toBe('2026-11-09')
    expect(weekOf('2026-11-15')).toBe('2026-11-09')
    expect(weekOf('2026-11-10', 0)).toBe('2026-11-08')
  })

  it('counts captures per week, oldest first and this week last, completed and archived ones too', () => {
    const today = '2026-11-10'
    const list = [
      captured('a', '2026-11-10'),
      captured('b', '2026-11-09', { status: 'completed' }),
      captured('c', '2026-11-08', { archived: true }),
      captured('d', '2026-10-26'),
      captured('e', '2025-01-01'),
    ]
    expect(capturedPerWeek(list, 3, today)).toEqual([
      { key: '2026-10-26', count: 1 },
      { key: '2026-11-02', count: 1 },
      { key: '2026-11-09', count: 2 },
    ])
    expect(capturedPerWeek(list, 12, today)).toHaveLength(12)
  })

  it('counts the inbox to sort and the active ideas, leaving archived ones out', async () => {
    const ideas = service()
    await ideas.captureIdea({ text: 'one' })
    await ideas.captureIdea({ text: 'two' })
    const active = await ideas.captureIdea({ text: 'three' })
    await ideas.setStatus(active.id, 'active')
    const shelved = await ideas.captureIdea({ text: 'four' })
    await ideas.archiveIdea(shelved.id)
    const insight = await ideas.getInsight()
    expect(insight).toMatchObject({ inbox: 2, active: 1 })
    expect(insight.perWeek).toHaveLength(12)
    expect(insight.perWeek.at(-1)?.count).toBe(4)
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
