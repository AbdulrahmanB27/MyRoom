import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createCompanionServer } from '../../../companion/server.mjs'
import { announcingStorage } from '@/core/storage/changeFeed'
import { describeStorageConformance } from '@/core/storage/storageConformance'
import { createCompanionStorage } from './companionStorage'

// The real companion server on an ephemeral port with a throwaway data
// file — the adapter must honor the exact same contract as IndexedDB
// and memory storage.
const dir = mkdtempSync(join(tmpdir(), 'myroom-companion-'))
const companion = createCompanionServer({ port: 0, dataFile: join(dir, 'data.json') })
const { port } = await companion.start()
const baseUrl = `http://127.0.0.1:${port}`

afterAll(async () => {
  await companion.stop()
  rmSync(dir, { recursive: true, force: true })
})

describeStorageConformance('companion (file-backed server)', () => createCompanionStorage(baseUrl))

describe('provider approvals in shared storage', () => {
  const origin = { origin: baseUrl }
  const link = (id: string) => ({ id, localId: id, remoteId: 'online-' + id, scope: 'scope', baseline: 'approved' })
  async function write(path: string, item: object, headers: Record<string, string> = origin, method = 'PUT') {
    const response = await fetch(baseUrl + '/api/' + path, {
      method, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(item),
    })
    expect(response.ok).toBe(true)
    await response.text()
  }
  async function readLink(id: string) {
    const response = await fetch(baseUrl + '/api/collection/core.providerLinks/' + id)
    return response.json()
  }

  it('keeps ordinary desktop edits and invalidates approval for imported links or linked local records', async () => {
    const storage = createCompanionStorage(baseUrl)
    await storage.clear()
    await write('collection/core.providerLinks/a', link('a'))
    await write('collection/core.providerLinks/b', link('b'))
    await write('collection/tasks.tasks/a', { id: 'a', title: 'New title' })
    await write('collection/calendar.events/b', { id: 'b' })
    expect(await readLink('a')).toEqual(link('a'))
    await write('import', { collections: { 'tasks.tasks': [{ id: 'a', title: 'Imported title' }] } }, origin, 'POST')
    expect(await readLink('a')).toEqual({ ...link('a'), baseline: '' })
    expect(await readLink('b')).toEqual(link('b'))
    await write('import', { mode: 'replace', collections: { 'calendar.events': [], 'core.providerLinks': [link('b')] } }, origin, 'POST')
    expect(await readLink('b')).toEqual({ ...link('b'), baseline: '' })
    await write('import', { collections: { 'core.providerLinks': [link('a')] } }, origin, 'POST')
    expect(await readLink('a')).toEqual({ ...link('a'), baseline: '' })
  })

  it('keeps peer and opaque-origin edits available for manual review', async () => {
    await write('collection/core.providerLinks/a', link('a'))
    await write('collection/tasks.tasks/a', { id: 'a' }, { origin: 'null' })
    expect(await readLink('a')).toEqual({ ...link('a'), baseline: '' })
    await write('collection/core.providerLinks/a', link('a'), { ...origin, 'x-myroom-relay': '1' })
    expect(await readLink('a')).toEqual({ ...link('a'), baseline: '' })
    await write('collection/core.providerLinks/a', link('a'))
    await write('collection/tasks.tasks/a', {}, { ...origin, 'x-myroom-relay': '1' }, 'DELETE')
    expect(await readLink('a')).toEqual({ ...link('a'), baseline: '' })
  })
})

describe('companion refreshes', () => {
  type Note = { id: string; userId: string; title: string; createdAt: string; updatedAt: string; archived: boolean }

  it('shares a render burst, isolates callers and fetches fresh data on later reads', async () => {
    const storage = createCompanionStorage(baseUrl)
    const notes = storage.store<Note>('test.burst')
    const note = await notes.create({ title: 'original' }, { id: 'task:one' })
    const requests = vi.spyOn(globalThis, 'fetch')
    try {
      const [left, right, matches] = await Promise.all([notes.list(), notes.list(), notes.search('original', ['title'])])
      expect(requests).toHaveBeenCalledTimes(1)
      left[0].title = 'mutated'
      expect(right[0].title).toBe('original')
      expect(matches[0].title).toBe('original')
      await notes.list()
      expect(requests).toHaveBeenCalledTimes(2)
      expect(await notes.getById(note.id)).toEqual(note)
      expect(requests.mock.calls.at(-1)?.[0]).toBe(baseUrl + '/api/collection/test.burst/task%3Aone')
      expect(await notes.getById('gone')).toBeUndefined()
    } finally {
      requests.mockRestore()
    }
  })

  it('preserves conditional saves through change notifications', async () => {
    const notes = announcingStorage(createCompanionStorage(baseUrl), () => false).store<Note>('test.check')
    const original = await notes.create({ title: 'old' })
    await notes.update(original.id, { title: 'new' }, original)
    await expect(notes.update(original.id, { title: 'stale' }, original)).rejects.toThrow(/record changed/)
    expect((await notes.getById(original.id))?.title).toBe('new')
  })
})

describe('companion persistence', () => {
  it('survives a server restart via the data file', async () => {
    const storage = createCompanionStorage(baseUrl)
    const notes = storage.store<{ id: string; userId: string; title: string; createdAt: string; updatedAt: string; archived: boolean }>(
      'test.persist',
    )
    const note = await notes.create({ title: 'still here' })
    companion.flush()

    const reborn = createCompanionServer({ port: 0, dataFile: join(dir, 'data.json') })
    const started = await reborn.start()
    try {
      const storage2 = createCompanionStorage(`http://127.0.0.1:${started.port}`)
      const found = await storage2.store<{ id: string; userId: string; title: string; createdAt: string; updatedAt: string; archived: boolean }>('test.persist').getById(note.id)
      expect(found?.title).toBe('still here')
    } finally {
      await reborn.stop()
    }
  })
})
