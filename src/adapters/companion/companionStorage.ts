import { applyArchive, applyPatch, applyQuery, matchesSearch, newEntity } from '@/core/storage/entityOps'
import type { BaseEntity, EntityStore, ExportBundle, StorageInterface } from '@/core/types'

export interface CompanionStorageOptions {
  /**
   * The sync password, sent as a bearer token. Only devices reaching the
   * companion over the network need it; callers on the same PC are
   * trusted without one (docs/COMPANION.md).
   */
  key?: string
  /** Fired when the companion rejects the key (it changed on the host PC). */
  onUnauthorized?: () => void
  /**
   * Fired when the companion this device paired with now shows another
   * PC's room and won't relay for it (409): the address of that room.
   */
  onFollows?: (url: string | undefined) => void
  /** Fired after a write lands, with the collection ('*' for import/clear). */
  onWrite?: (collection: string) => void
}

/**
 * Companion adapter: same entity semantics as every other adapter (all
 * logic lives in the shared entityOps), persisted through the local
 * companion server's dumb record-store API instead of IndexedDB — which
 * is what lets the browser, extension, and wallpaper share one dataset
 * on disk. See docs/COMPANION.md.
 */
export function createCompanionStorage(baseUrl: string, options: CompanionStorageOptions = {}): StorageInterface {
  async function request<T>(path: string, init?: RequestInit, allowMissing = false): Promise<T> {
    const headers: Record<string, string> = {}
    if (init?.body) headers['content-type'] = 'application/json'
    if (options.key) headers.authorization = `Bearer ${options.key}`
    const response = await fetch(`${baseUrl}${path}`, { ...init, headers })
    if (allowMissing && response.status === 404) return undefined as T
    if (response.status === 401) options.onUnauthorized?.()
    if (response.status === 412) throw new Error('The MyRoom record changed. Check again before syncing.')
    if (response.status === 409) {
      const body = (await response.clone().json().catch(() => ({}))) as { reason?: string; follow?: string }
      if (body.reason === 'follows') options.onFollows?.(body.follow)
    }
    if (!response.ok) throw new Error(`companion ${path}: HTTP ${response.status}`)
    return response.status === 204 ? (undefined as T) : ((await response.json()) as T)
  }
  // React mounts the stat, chart and card in one pass. Share that burst of
  // reads only. A later microtask (including a sync recheck) always reads
  // afresh, even if the first response hasn't arrived yet.
  const burst = new Map<string, Promise<BaseEntity[]>>()
  function rows<T extends BaseEntity>(collection: string): Promise<T[]> {
    const previous = burst.get(collection)
    if (previous) return previous.then((items) => structuredClone(items) as T[])
    const read = request<T[]>(`/api/collection/${collection}`)
    burst.set(collection, read)
    queueMicrotask(() => {
      if (burst.get(collection) === read) burst.delete(collection)
    })
    return read
  }
  // Ids are opaque (natural keys like 'module:schedule', not only UUIDs); the server decodes them.
  const recordPath = (collection: string, id: string) => `/api/collection/${collection}/${encodeURIComponent(id)}`
  const put = async <T extends BaseEntity>(collection: string, entity: T, expected?: T) => {
    burst.delete(collection)
    const saved = await request<T>(recordPath(collection, entity.id), expected
      ? { method: 'POST', body: JSON.stringify({ expected, entity }) }
      : { method: 'PUT', body: JSON.stringify(entity) })
    options.onWrite?.(collection)
    return saved
  }

  function store<T extends BaseEntity>(collection: string): EntityStore<T> {
    // A single lookup must never reuse a dashboard snapshot. Dot segments
    // are normalized by URL parsers, so keep those opaque legacy IDs local.
    const getById = async (id: string): Promise<T | undefined> => {
      if (!id || id === '.' || id === '..') {
        const all = await request<T[]>(`/api/collection/${collection}`)
        return all.find((row) => row.id === id)
      }
      return request<T | undefined>(recordPath(collection, id), undefined, true)
    }
    const mustGet = async (id: string): Promise<T> => {
      const entity = await getById(id)
      if (!entity) throw new Error(`not found: ${collection}/${id}`)
      return entity
    }
    return {
      async list(query) {
        return applyQuery(await rows<T>(collection), query)
      },
      getById,
      async create(input, options) {
        return put(collection, newEntity<T>(input, options?.id))
      },
      async update(id, patch, expected) {
        if (expected && expected.id !== id) throw new Error('The MyRoom record changed.')
        return put(collection, applyPatch(expected ?? await mustGet(id), patch), expected)
      },
      async delete(id) {
        burst.delete(collection)
        await request(recordPath(collection, id), { method: 'DELETE' })
        options.onWrite?.(collection)
      },
      async archive(id, archived = true, archivedAt) {
        return put(collection, applyArchive(await mustGet(id), archived, archivedAt))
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
      burst.clear()
      await request('/api/import', { method: 'POST', body: JSON.stringify({ collections: bundle.collections, mode }) })
      options.onWrite?.('*')
    },
    async clear() {
      burst.clear()
      await request('/api/clear', { method: 'POST' })
      options.onWrite?.('*')
    },
  }
}
