import { applyArchive, applyPatch, applyQuery, matchesSearch, newEntity } from '@/core/storage/entityOps'
import type { BaseEntity, EntityStore, ExportBundle, StorageInterface } from '@/core/types'

/**
 * In-memory adapter. Stands in for the future cloud adapter in
 * hub-connected mode and backs fast tests. Not persistent by design.
 */
export function createMemoryStorage(): StorageInterface {
  const collections = new Map<string, Map<string, BaseEntity>>()

  function table(collection: string): Map<string, BaseEntity> {
    let existing = collections.get(collection)
    if (!existing) {
      existing = new Map()
      collections.set(collection, existing)
    }
    return existing
  }

  function store<T extends BaseEntity>(collection: string): EntityStore<T> {
    const rows = () => [...table(collection).values()] as T[]
    const mustGet = (id: string): T => {
      const entity = table(collection).get(id) as T | undefined
      if (!entity) throw new Error(`not found: ${collection}/${id}`)
      return entity
    }
    return {
      async list(query) {
        return applyQuery(rows(), query)
      },
      async getById(id) {
        return table(collection).get(id) as T | undefined
      },
      async create(input, options) {
        const entity = newEntity<T>(input, options?.id)
        table(collection).set(entity.id, entity)
        return entity
      },
      async update(id, patch, expected) {
        const next = applyPatch(mustGet(id), patch, expected)
        table(collection).set(id, next)
        return next
      },
      async delete(id) {
        table(collection).delete(id)
      },
      async archive(id, archived = true, archivedAt) {
        const next = applyArchive(mustGet(id), archived, archivedAt)
        table(collection).set(id, next)
        return next
      },
      async search(text, fields) {
        return rows().filter((row) => !row.archived && matchesSearch(row, text, fields))
      },
    }
  }

  return {
    kind: 'mock-cloud',
    store,
    async exportData(names) {
      const included = names ?? [...collections.keys()]
      const bundle: ExportBundle = {
        format: 'myroom-export',
        version: 1,
        exportedAt: new Date().toISOString(),
        collections: {},
      }
      for (const name of included) {
        bundle.collections[name] = [...table(name).values()]
      }
      return bundle
    },
    async importData(bundle, mode = 'merge') {
      for (const [name, entities] of Object.entries(bundle.collections)) {
        if (mode === 'replace') table(name).clear()
        for (const entity of entities) {
          table(name).set(entity.id, entity)
        }
      }
    },
    async clear() {
      collections.clear()
    },
  }
}
