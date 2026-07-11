import { createIndexedDbStorage } from '@/adapters/local/indexedDbStorage'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { storageKindFor } from '../runtime/runtime'
import type { RuntimeMode, StorageInterface, StorageKind } from '../types'

const instances = new Map<StorageKind, StorageInterface>()

/**
 * Resolves the storage adapter for a runtime mode. Instances are cached
 * per kind so every shell (room, simple, standalone) shares one adapter
 * and sees the same data.
 */
export function getStorage(mode: RuntimeMode): StorageInterface {
  const kind = storageKindFor(mode)
  let storage = instances.get(kind)
  if (!storage) {
    storage = kind === 'local' ? createIndexedDbStorage() : createMemoryStorage()
    instances.set(kind, storage)
  }
  return storage
}
