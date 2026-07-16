import { applyArchive, applyPatch, applyQuery, matchesSearch, newEntity } from '@/core/storage/entityOps'
import type { BaseEntity, EntityStore, ExportBundle, StorageInterface } from '@/core/types'

/**
 * Companion adapter: same entity semantics as every other adapter (all
 * logic lives in the shared entityOps), persisted through the local
 * companion server's dumb record-store API instead of IndexedDB — which
 * is what lets the browser, extension, and wallpaper share one dataset
 * on disk. See docs/COMPANION.md.
 */
export function createCompanionStorage(baseUrl: string): StorageInterface {
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    })
    if (!response.ok) throw new Error(`companion ${path}: HTTP ${response.status}`)
    return response.status === 204 ? (undefined as T) : ((await response.json()) as T)
  }
  const rows = <T extends BaseEntity>(collection: string) =>
    request<T[]>(`/api/collection/${collection}`)
  const put = <T extends BaseEntity>(collection: string, entity: T) =>
    request<T>(`/api/collection/${collection}/${entity.id}`, { method: 'PUT', body: JSON.stringify(entity) })

  function store<T extends BaseEntity>(collection: string): EntityStore<T> {
    const mustGet = async (id: string): Promise<T> => {
      const all = await rows<T>(collection)
      const entity = all.find((row) => row.id === id)
      if (!entity) throw new Error(`not found: ${collection}/${id}`)
      return entity
    }
    return {
      async list(query) {
        return applyQuery(await rows<T>(collection), query)
      },
      async getById(id) {
        return (await rows<T>(collection)).find((row) => row.id === id)
      },
      async create(input) {
        return put(collection, newEntity<T>(input))
      },
      async update(id, patch) {
        return put(collection, applyPatch(await mustGet(id), patch))
      },
      async delete(id) {
        await request(`/api/collection/${collection}/${id}`, { method: 'DELETE' })
      },
      async archive(id, archived = true) {
        return put(collection, applyArchive(await mustGet(id), archived))
      },
      async search(text, fields) {
        return (await rows<T>(collection)).filter((row) => !row.archived && matchesSearch(row, text, fields))
      },
    }
  }

  return {
    kind: 'companion',
    store,
    async exportData(names) {
      const { collections } = await request<{ collections: Record<string, BaseEntity[]> }>('/api/data')
      const included = names ?? Object.keys(collections)
      const bundle: ExportBundle = {
        format: 'myroom-export',
        version: 1,
        exportedAt: new Date().toISOString(),
        collections: {},
      }
      for (const name of included) bundle.collections[name] = collections[name] ?? []
      return bundle
    },
    async importData(bundle, mode = 'merge') {
      await request('/api/import', { method: 'POST', body: JSON.stringify({ collections: bundle.collections, mode }) })
    },
    async clear() {
      await request('/api/clear', { method: 'POST' })
    },
  }
}
