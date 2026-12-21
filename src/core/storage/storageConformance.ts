import { describe, expect, it } from 'vitest'
import type { BaseEntity, StorageInterface } from '../types'

interface Note extends BaseEntity {
  title: string
  body: string
}

/**
 * Behavioral contract for every storage adapter. Both adapters run this
 * exact suite — if it passes, runtime modes can swap adapters without
 * modules noticing.
 */
export function describeStorageConformance(
  name: string,
  makeStorage: () => StorageInterface | Promise<StorageInterface>,
) {
  describe(`storage conformance: ${name}`, () => {
    async function fresh() {
      const storage = await makeStorage()
      await storage.clear()
      return storage
    }

    it('creates entities with generated base fields', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      const note = await notes.create({ title: 'First', body: 'hello' })
      expect(note.id).toBeTruthy()
      expect(note.userId).toBeTruthy()
      expect(note.createdAt).toBeTruthy()
      expect(note.updatedAt).toBe(note.createdAt)
      expect(note.archived).toBe(false)
      expect(await notes.getById(note.id)).toEqual(note)
    })

    it('updates entities while protecting identity fields', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      const note = await notes.create({ title: 'First', body: 'hello' })
      const updated = await notes.update(note.id, { title: 'Renamed' })
      expect(updated.title).toBe('Renamed')
      expect(updated.body).toBe('hello')
      expect(updated.id).toBe(note.id)
      expect(updated.createdAt).toBe(note.createdAt)
      expect(updated.updatedAt >= note.updatedAt).toBe(true)
    })

    it('creates with a chosen id: the same id twice, even at once, is one record', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      // Two surfaces seeding the same natural-key record concurrently.
      await Promise.all([
        notes.create({ title: 'Seeded', body: '' }, { id: 'module:seeded' }),
        notes.create({ title: 'Seeded', body: '' }, { id: 'module:seeded' }),
      ])
      const all = await notes.list()
      expect(all.map((n) => n.id)).toEqual(['module:seeded'])
      expect((await notes.getById('module:seeded'))?.title).toBe('Seeded')
      const updated = await notes.update('module:seeded', { title: 'Renamed' })
      expect(updated.id).toBe('module:seeded')
    })

    it('allows only one writer for a reviewed snapshot and never recreates a deleted item', async () => {
      const notes = (await fresh()).store<Note>('test.notes')
      const first = await notes.create({ title: 'Initial', body: '' })
      const outcomes = await Promise.allSettled(['Desktop', 'Provider'].map((title) =>
        notes.update(first.id, { title }, first)))
      expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
      const latest = await notes.getById(first.id)
      expect(latest?.title).not.toBe('Initial')
      await expect(notes.update(first.id, { title: 'Stale' }, first)).rejects.toThrow()
      expect(await notes.getById(first.id)).toEqual(latest)
      await notes.delete(first.id)
      await expect(notes.update(first.id, { title: 'Deleted' }, latest)).rejects.toThrow()
      expect(await notes.getById(first.id)).toBeUndefined()
    })

    it('rejects updates to missing entities', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      await expect(notes.update('nope', { title: 'x' })).rejects.toThrow('not found')
    })

    it('deletes entities', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      const note = await notes.create({ title: 'Bye', body: '' })
      await notes.delete(note.id)
      expect(await notes.getById(note.id)).toBeUndefined()
    })

    it('archives and unarchives; list hides archived by default', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      const note = await notes.create({ title: 'Keep', body: '' })
      const archived = await notes.archive(note.id)
      expect(archived.archived).toBe(true)
      expect(archived.archivedAt).toBeTruthy()
      expect(await notes.list()).toHaveLength(0)
      expect(await notes.list({ includeArchived: true })).toHaveLength(1)
      const restored = await notes.archive(note.id, false)
      expect(restored.archived).toBe(false)
      expect(await notes.list()).toHaveLength(1)
    })

    it('archives with an earlier date when given one (an undone restore)', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      const note = await notes.create({ title: 'Keep', body: '' })
      const first = '2026-03-01T09:00:00.000Z'
      await notes.archive(note.id, true, first)
      await notes.archive(note.id, false)
      const again = await notes.archive(note.id, true, first)
      expect(again.archivedAt).toBe(first)
      expect((await notes.getById(note.id))?.archivedAt).toBe(first)
    })

    it('lists with filter, sort, and limit', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      await notes.create({ title: 'b', body: 'x' })
      await notes.create({ title: 'a', body: 'x' })
      await notes.create({ title: 'c', body: 'y' })
      const filtered = await notes.list({ filter: { body: 'x' }, sortBy: 'title', sortDir: 'asc' })
      expect(filtered.map((n) => n.title)).toEqual(['a', 'b'])
      const limited = await notes.list({ sortBy: 'title', sortDir: 'asc', limit: 2 })
      expect(limited.map((n) => n.title)).toEqual(['a', 'b'])
    })

    it('searches case-insensitively across given fields, skipping archived', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      await notes.create({ title: 'Rocket engine', body: 'thrust' })
      const hidden = await notes.create({ title: 'rocket fuel', body: '' })
      await notes.archive(hidden.id)
      await notes.create({ title: 'Garden', body: 'the rocket salad' })
      expect(await notes.search('ROCKET', ['title'])).toHaveLength(1)
      expect(await notes.search('rocket', ['title', 'body'])).toHaveLength(2)
      expect(await notes.search('', ['title'])).toHaveLength(0)
    })

    it('keeps collections isolated', async () => {
      const storage = await fresh()
      const a = storage.store<Note>('test.a')
      const b = storage.store<Note>('test.b')
      await a.create({ title: 'only in a', body: '' })
      expect(await b.list()).toHaveLength(0)
    })

    it('exports and imports a roundtrip bundle (merge)', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      const note = await notes.create({ title: 'Kept', body: '' })
      const bundle = await storage.exportData(['test.notes'])
      expect(bundle.format).toBe('myroom-export')
      expect(bundle.collections['test.notes']).toHaveLength(1)

      await notes.delete(note.id)
      await storage.importData(bundle)
      expect(await notes.getById(note.id)).toBeTruthy()
    })

    it('replace-mode import clears the collection first', async () => {
      const storage = await fresh()
      const notes = storage.store<Note>('test.notes')
      const original = await notes.create({ title: 'Original', body: '' })
      const bundle = await storage.exportData(['test.notes'])
      await notes.delete(original.id)
      const extra = await notes.create({ title: 'Extra', body: '' })
      await storage.importData(bundle, 'replace')
      const all = await notes.list()
      expect(all.map((n) => n.id)).toEqual([original.id])
      expect(await notes.getById(extra.id)).toBeUndefined()
    })
  })
}
