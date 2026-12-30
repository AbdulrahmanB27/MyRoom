import { expect, it, vi } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { change, watchlist, MAX_TRACKED } from './watchlist'

const collection = 'ext-twitch.entries'

it('keeps one sample a day, only for what is followed', async () => {
  const list = watchlist(createMemoryStorage(), collection)
  await list.add('a', 'A', { followers: 10 }, '2026-05-01')
  await list.record([{ key: 'a', name: 'A2', values: { followers: 12 } }, { key: 'b', name: 'B', values: { followers: 1 } }], '2026-05-03')
  await list.record([{ key: 'a', name: 'A2', values: { followers: 15 } }], '2026-05-03')
  const [row, ...others] = await list.list()
  expect(others).toEqual([])
  expect(row).toEqual({ key: 'a', name: 'A2', samples: [{ day: '2026-05-01', values: { followers: 10 } }, { day: '2026-05-03', values: { followers: 15 } }] })
  expect(change(row.samples, 'followers', 7, '2026-05-04')).toEqual({ value: 5, since: '2026-05-01' })
  expect(change(row.samples, 'followers', 2, '2026-05-04')).toBeUndefined()
  await list.remove('a')
  expect(await list.list()).toEqual([])
})

it('limits the list and drops damaged backup rows', async () => {
  const storage = createMemoryStorage()
  const list = watchlist(storage, collection)
  await storage.store(collection).create({ name: 4, samples: [] } as never)
  for (let i = 1; i < MAX_TRACKED; i++) await list.add('k' + i, 'K', {}, '2026-05-01')
  await expect(list.add('last', 'K', {})).rejects.toThrow(/Stop following/)
  expect(await list.list()).toHaveLength(MAX_TRACKED - 1)
})

it('archives, stops recording, and restores earlier samples when followed again', async () => {
  const storage = createMemoryStorage()
  const list = watchlist(storage, collection)
  await list.add('game', 'First', { visits: 10 }, '2026-05-01')
  await list.remove('game')
  await list.record([{ key: 'game', name: 'Gone', values: { visits: 15 } }], '2026-05-02')
  expect(await list.list()).toEqual([])
  expect(await storage.store(collection).getById('game')).toMatchObject({ archived: true })
  await list.add('game', 'New name', { visits: 20 }, '2026-05-03')
  const [restored] = await list.list()
  expect(restored.name).toBe('New name')
  expect(restored.samples).toEqual([
    { day: '2026-05-01', values: { visits: 10 } },
    { day: '2026-05-03', values: { visits: 20 } },
  ])
})

it('reads once for 100 games, ignores unchanged and unfollowed games, and writes against the expected row', async () => {
  const storage = createMemoryStorage()
  const rows = storage.store(collection)
  vi.spyOn(storage, 'store').mockReturnValue(rows)
  const list = watchlist(storage, collection)
  const games = Array.from({ length: 100 }, (_, i) => ({ key: String(i), name: 'Game', values: { visits: i } }))
  for (const game of games.slice(0, MAX_TRACKED)) await list.add(game.key, game.name, game.values, '2026-05-01')
  const get = vi.spyOn(rows, 'getById')
  const read = vi.spyOn(rows, 'list')
  const write = vi.spyOn(rows, 'update')
  await list.record([...games, { ...games[0], values: { visits: 42 } }], '2026-05-01')
  expect(get).not.toHaveBeenCalled()
  expect(read).toHaveBeenCalledTimes(1)
  expect(write).toHaveBeenCalledTimes(1)
  expect(write).toHaveBeenCalledWith('0', expect.objectContaining({ samples: [{ day: '2026-05-01', values: { visits: 42 } }] }),
    expect.objectContaining({ id: '0', samples: [{ day: '2026-05-01', values: { visits: 0 } }] }))
})

it('does not revive a game unfollowed mid-refresh and still saves the remaining readings', async () => {
  const storage = createMemoryStorage()
  const rows = storage.store(collection)
  vi.spyOn(storage, 'store').mockReturnValue(rows)
  const list = watchlist(storage, collection)
  const games = ['a', 'b'].map(key => ({ key, name: key, values: { playing: 8 } }))
  for (const game of games) await list.add(game.key, game.name, game.values, '2026-05-01')
  const snapshot = await rows.list({ sortBy: 'createdAt', sortDir: 'asc' })
  await rows.archive('a')
  vi.spyOn(rows, 'list').mockResolvedValueOnce(snapshot)
  await expect(list.record(games, '2026-05-02')).rejects.toThrow(/changed/)
  const active = await list.list()
  expect(active.map(row => row.key)).toEqual(['b'])
  expect(active[0].samples).toHaveLength(2)
})
