import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { inTurn } from './writeQueue'

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('inTurn', () => {
  it('runs changes on one key one after another, never overlapping', async () => {
    const storage = createMemoryStorage()
    const log: string[] = []
    const change = (name: string) => async () => {
      log.push(`${name} start`)
      await tick()
      log.push(`${name} end`)
      return name
    }
    const results = await Promise.all([inTurn(storage, 'list', change('a')), inTurn(storage, 'list', change('b'))])
    expect(results).toEqual(['a', 'b'])
    expect(log).toEqual(['a start', 'a end', 'b start', 'b end'])
  })

  it('a failed change rejects its own caller and does not hold up the next', async () => {
    const storage = createMemoryStorage()
    const failed = inTurn(storage, 'list', async () => {
      throw new Error('nope')
    })
    const next = inTurn(storage, 'list', async () => 'ran')
    await expect(failed).rejects.toThrow('nope')
    await expect(next).resolves.toBe('ran')
  })

  it('other keys and other storages run alongside', async () => {
    const storage = createMemoryStorage()
    const log: string[] = []
    const change = (name: string) => async () => {
      log.push(`${name} start`)
      await tick()
      log.push(`${name} end`)
    }
    await Promise.all([
      inTurn(storage, 'habits', change('habits')),
      inTurn(storage, 'goals', change('goals')),
      inTurn(createMemoryStorage(), 'habits', change('elsewhere')),
    ])
    expect(log.slice(0, 3)).toEqual(['habits start', 'goals start', 'elsewhere start'])
  })
})
