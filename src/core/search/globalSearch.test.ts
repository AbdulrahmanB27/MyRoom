import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { globalSearch } from './globalSearch'
import type { ModuleItemRef, ModuleManifest } from '../types'

function fakeManifest(id: string, overrides: Partial<ModuleManifest> = {}): ModuleManifest {
  return {
    id,
    name: id,
    version: '1.0.0',
    description: id,
    icon: () => null,
    accentColor: '#000',
    category: 'test',
    supportsStandalone: true,
    supportsHub: true,
    basePath: id,
    collections: [`${id}.items`],
    navItems: [],
    View: () => null,
    widget: { title: id, size: 'small', roomSlot: id, Component: () => null },
    settings: { defaults: {} },
    ...overrides,
  }
}

const item = (id: string): ModuleItemRef => ({ id, type: 'thing', title: `Item ${id}`, path: `thing/${id}` })

describe('global search', () => {
  const storage = createMemoryStorage()

  it('returns nothing for a blank query without calling modules', async () => {
    const spy = fakeManifest('a', {
      capabilities: {
        search: async () => {
          throw new Error('should not be called')
        },
      },
    })
    expect(await globalSearch([spy], storage, '   ')).toEqual([])
  })

  it('aggregates hits from searchable modules and skips silent ones', async () => {
    const withSearch = fakeManifest('a', {
      capabilities: { search: async () => [item('1'), item('2')] },
    })
    const withoutSearch = fakeManifest('b')
    const hits = await globalSearch([withSearch, withoutSearch], storage, 'x')
    expect(hits).toHaveLength(2)
    expect(hits[0].module.id).toBe('a')
  })

  it('caps results per module and survives a throwing module', async () => {
    const noisy = fakeManifest('noisy', {
      capabilities: { search: async () => Array.from({ length: 20 }, (_, i) => item(String(i))) },
    })
    const broken = fakeManifest('broken', {
      capabilities: {
        search: async () => {
          throw new Error('boom')
        },
      },
    })
    const calm = fakeManifest('calm', { capabilities: { search: async () => [item('c')] } })
    const hits = await globalSearch([noisy, broken, calm], storage, 'x')
    expect(hits.filter((hit) => hit.module.id === 'noisy')).toHaveLength(6)
    expect(hits.filter((hit) => hit.module.id === 'calm')).toHaveLength(1)
  })
})
