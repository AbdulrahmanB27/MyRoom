import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { applyArchive, applyPatch, applyQuery, matchesSearch, newEntity } from '@/core/storage/entityOps'
import type { BaseEntity, EntityStore, ExportBundle, StorageInterface } from '@/core/types'

/**
 * Local-first adapter over IndexedDB. One object store holds every
 * collection as { collection, id, data } rows, so adding a module never
 * requires a database version bump.
 */

interface Row {
  collection: string
  id: string
  data: BaseEntity
}

interface MyRoomDB extends DBSchema {
  records: {
    key: [string, string]
    value: Row
    indexes: { 'by-collection': string }
  }
}

const DB_NAME = 'myroom'
const DB_VERSION = 1

export function createIndexedDbStorage(dbName = DB_NAME): StorageInterface {
  let dbPromise: Promise<IDBPDatabase<MyRoomDB>> | null = null

  function db(): Promise<IDBPDatabase<MyRoomDB>> {
    dbPromise ??= openDB<MyRoomDB>(dbName, DB_VERSION, {
      upgrade(database) {
        const records = database.createObjectStore('records', {
          keyPath: ['collection', 'id'],
        })
        records.createIndex('by-collection', 'collection')
      },
    })
    return dbPromise
  }

  async function rowsOf(collection: string): Promise<BaseEntity[]> {
    const rows = await (await db()).getAllFromIndex('records', 'by-collection', collection)
    return rows.map((row) => row.data)
  }

  async function put(collection: string, entity: BaseEntity): Promise<void> {
    await (await db()).put('records', { collection, id: entity.id, data: entity })
  }

  function store<T extends BaseEntity>(collection: string): EntityStore<T> {
    const mustGet = async (id: string): Promise<T> => {
      const row = await (await db()).get('records', [collection, id])
      if (!row) throw new Error(`not found: ${collection}/${id}`)
      return row.data as T
    }
    return {
      async list(query) {
        return applyQuery((await rowsOf(collection)) as T[], query)
      },
      async getById(id) {
        const row = await (await db()).get('records', [collection, id])
        return row?.data as T | undefined
      },
      async create(input, options) {
        const entity = newEntity<T>(input, options?.id)
        await put(collection, entity)
        return entity
      },
      async update(id, patch, expected) {
        const tx = (await db()).transaction('records', 'readwrite')
        const row = await tx.store.get([collection, id])
        if (!row) throw new Error(`not found: ${collection}/${id}`)
        const next = applyPatch(row.data as T, patch, expected)
        await Promise.all([tx.store.put({ collection, id, data: next }), tx.done])
        return next
      },
      async delete(id) {
        await (await db()).delete('records', [collection, id])
      },
      async archive(id, archived = true, archivedAt) {
        const next = applyArchive(await mustGet(id), archived, archivedAt)
        await put(collection, next)
        return next
      },
      async search(text, fields) {
        const rows = (await rowsOf(collection)) as T[]
        return rows.filter((row) => !row.archived && matchesSearch(row, text, fields))
      },
    }
  }

  return {
    kind: 'local',
    store,
    async exportData(names) {
      const all = await (await db()).getAll('records')
      const included = names ?? [...new Set(all.map((row) => row.collection))]
      const bundle: ExportBundle = {
        format: 'myroom-export',
        version: 1,
        exportedAt: new Date().toISOString(),
        collections: {},
      }
      for (const name of included) {
        bundle.collections[name] = all.filter((row) => row.collection === name).map((row) => row.data)
      }
      return bundle
    },
    async importData(bundle, mode = 'merge') {
      const database = await db()
      const tx = database.transaction('records', 'readwrite')
      for (const [name, entities] of Object.entries(bundle.collections)) {
        if (mode === 'replace') {
          for (const key of await tx.store.index('by-collection').getAllKeys(name)) {
            await tx.store.delete(key)
          }
        }
        for (const entity of entities) {
          await tx.store.put({ collection: name, id: entity.id, data: entity })
        }
      }
      await tx.done
    },
    async clear() {
      await (await db()).clear('records')
    },
  }
}
