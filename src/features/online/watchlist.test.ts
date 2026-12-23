import { expect, it } from 'vitest'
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
