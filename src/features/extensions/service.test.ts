import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createLinkService } from '@/core/links/linkService'
import templates from './catalog.json'
import { MAX_BYTES, MAX_FIELDS, MAX_INSTALLED, moduleId, parseDefinition, readDefinition } from './schema'
import { cleanEntry, extensionService, entryService, type Installation } from './service'

const [books, plants] = templates.map(parseDefinition)

describe('portable extension definitions', () => {
  it('round-trips each bundled list without adding permissions or personal data', () => {
    expect(templates.map((item) => readDefinition(JSON.stringify(item)))).toEqual(templates)
    expect(new Set(templates.map((item) => item.id)).size).toBe(templates.length)
  })

  it('rejects scripts, paths, unknown versions, duplicate fields, reserved names and unsafe types', () => {
    const field = books.fields[0]
    for (const change of [
      { schemaVersion: 2 }, { action: 'fetch' }, { permissions: [] }, { id: '../ideas' },
      { id: 'twitch' }, { id: 'youtube' }, { id: 'constructor' }, { icon: 'https://example.com' },
      { accent: 'url(data:)' }, { name: '\u202eSecret' }, { fields: [{ ...field, key: '__proto__' }] },
      { fields: [{ ...field, key: 'title' }] }, { fields: [{ ...field, type: 'script' }] },
      { fields: [{ ...field, script: '' }] }, { fields: [field, { ...field, label: 'Copy' }] },
      { fields: [field, { ...field, key: 'writer' }] }, { fields: Array(MAX_FIELDS + 1).fill(field) },
    ]) expect(() => parseDefinition({ ...books, ...change })).toThrow()
    expect(() => readDefinition('"youtube"')).toThrow()
    expect(() => readDefinition('[')).toThrow(/JSON/)
    expect(() => readDefinition('é'.repeat(MAX_BYTES))).toThrow(/16 KB/)
    expect(() => readDefinition(JSON.stringify(books).replace('{', '{"__proto__":{},'))).toThrow()
  })

  it('checks typed fields and limits titles and text', () => {
    expect(cleanEntry(books, '  Title  ', { author: ' A ', page: '0', finished: false, other: true }))
      .toEqual({ title: 'Title', values: { author: 'A', page: 0, finished: false } })
    expect(() => cleanEntry(books, ' ', {})).toThrow()
    expect(() => cleanEntry(books, 'Book', { author: 'A'.repeat(501) })).toThrow()
    expect(() => cleanEntry(books, 'Book', { finished: 'yes' })).toThrow()
    expect(() => cleanEntry(books, 'Book', { page: 'Infinity' })).toThrow()
    expect(() => cleanEntry(plants, 'Fern', { watered: '2025-02-29' })).toThrow()
    expect(cleanEntry(plants, 'Fern', { watered: '2024-02-29' }).values.watered).toBe('2024-02-29')
  })
})

describe('extension storage', () => {
  it('serializes duplicate installs and keeps disabled and uninstalled data recoverable', async () => {
    const storage = createMemoryStorage()
    const service = extensionService(storage)
    const entries = entryService(storage, books)
    const [first, second] = await Promise.allSettled([service.install(books), extensionService(storage).install(books)])
    expect(first.status).toBe('fulfilled')
    expect(second.status).toBe('rejected')
    const entry = await entries.create('Dune')
    const id = moduleId(books)
    await service.enable(id, false)
    expect((await service.list()).rows[0].enabled).toBe(false)
    await service.remove(id)
    const { removed, rows } = await service.list()
    expect(rows).toHaveLength(0)
    expect(removed[0].definition).toEqual(books)
    await expect(service.install({ ...books, fields: [] })).rejects.toThrow(/owns/)
    expect((await service.install(books)).enabled).toBe(true)
    expect(await entries.list()).toEqual([entry])
  })

  it('supports both bundled creator views, skips corrupt records and limits active installs', async () => {
    const storage = createMemoryStorage()
    const service = extensionService(storage)
    await service.install('twitch')
    await service.install('youtube')
    for (let index = 2; index < MAX_INSTALLED; index++) await service.install({ ...books, id: 'list-' + index })
    await expect(service.install(books)).rejects.toThrow(/Remove/)
    await storage.store<Installation>('core.extensions').create({ enabled: true, definition: books }, { id: 'tasks' })
    const result = await service.list()
    expect(result.rows.slice(0, 2).map((row) => row.id)).toEqual(['ext-twitch', 'ext-youtube'])
    expect(result.skipped).toBe(1)
  })

  it('keeps lists separate through create, edit, search, resolve, backup, restore and link cleanup', async () => {
    const storage = createMemoryStorage()
    const service = extensionService(storage)
    await service.install(books)
    await service.install(plants)
    const shelf = entryService(storage, books)
    const first = await shelf.create('Book A')
    await shelf.update(first.id, 'Book B', { author: 'Alex' })
    expect((await shelf.search('alex'))[0].title).toBe('Book B')
    expect((await shelf.resolve('entry', first.id))?.path).toBe('item/' + first.id)
    expect(await shelf.resolve('task', first.id)).toBeUndefined()
    expect(await entryService(storage, plants).list()).toHaveLength(0)
    const fern = await entryService(storage, plants).create('Fern')
    const from = { module: moduleId(books), id: first.id, type: 'entry' }
    const to = { module: moduleId(plants), id: fern.id, type: 'entry' }
    await createLinkService(storage).create(from, to)
    const backup = await storage.exportData()
    expect(Object.keys(backup.collections)).toEqual(expect.arrayContaining(['core.extensions', 'ext-reading-list.entries', 'ext-plant-care.entries']))
    const restored = createMemoryStorage()
    await restored.importData(JSON.parse(JSON.stringify(backup)))
    expect((await extensionService(restored).list()).rows).toHaveLength(2)
    const restoredShelf = entryService(restored, books)
    expect((await restoredShelf.list())[0].values.author).toBe('Alex')
    expect(await createLinkService(restored).listFor(to)).toHaveLength(1)
    await restoredShelf.remove(first.id)
    expect(await createLinkService(restored).listFor(to)).toHaveLength(0)
    expect(await restoredShelf.list()).toHaveLength(0)
    expect(await entryService(restored, plants).list()).toEqual([fern])
  })
})
