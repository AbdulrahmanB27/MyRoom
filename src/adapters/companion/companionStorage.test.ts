import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createCompanionServer } from '../../../companion/server.mjs'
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
