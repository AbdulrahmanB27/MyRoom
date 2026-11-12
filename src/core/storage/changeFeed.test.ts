import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { announcingStorage, useRemoteChanges } from './changeFeed'
import { inTurn } from './writeQueue'
import type { BaseEntity } from '../types'

interface Note extends BaseEntity {
  text: string
}

const data = () => useRemoteChanges.getState().data

describe('announcingStorage', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('announces a burst of writes once, after they land', async () => {
    const storage = announcingStorage(createMemoryStorage())
    const notes = storage.store<Note>('notes')
    const before = data()
    const note = await notes.create({ text: 'a' })
    await notes.update(note.id, { text: 'b' })
    await notes.archive(note.id)
    expect(data()).toBe(before)
    await vi.advanceTimersByTimeAsync(100)
    expect(data()).toBe(before + 1)
    await notes.delete(note.id)
    await vi.advanceTimersByTimeAsync(100)
    expect(data()).toBe(before + 2)
  })

  it('reads pass through and announce nothing', async () => {
    const inner = createMemoryStorage()
    const created = await inner.store<Note>('notes').create({ text: 'kept' })
    const notes = announcingStorage(inner).store<Note>('notes')
    const before = data()
    expect((await notes.list()).map((note) => note.text)).toEqual(['kept'])
    expect((await notes.getById(created.id))?.text).toBe('kept')
    expect(await notes.search('kep', ['text'])).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(500)
    expect(data()).toBe(before)
  })

  it('stays quiet while inactive, and a failed write announces nothing', async () => {
    let active = false
    const notes = announcingStorage(createMemoryStorage(), () => active).store<Note>('notes')
    const before = data()
    await notes.create({ text: 'a' })
    await vi.advanceTimersByTimeAsync(100)
    expect(data()).toBe(before)
    active = true
    await expect(notes.update('missing', { text: 'b' })).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(100)
    expect(data()).toBe(before)
  })

  it('takes turns in the wrapped storage queue', async () => {
    vi.useRealTimers()
    const inner = createMemoryStorage()
    const outer = announcingStorage(inner)
    const log: string[] = []
    const change = (name: string) => async () => {
      log.push(`${name} start`)
      await new Promise((resolve) => setTimeout(resolve, 0))
      log.push(`${name} end`)
    }
    await Promise.all([inTurn(inner, 'list', change('a')), inTurn(outer, 'list', change('b'))])
    expect(log).toEqual(['a start', 'a end', 'b start', 'b end'])
  })
})
