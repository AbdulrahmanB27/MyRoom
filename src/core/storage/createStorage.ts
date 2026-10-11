import { createCompanionStorage } from '@/adapters/companion/companionStorage'
import { createIndexedDbStorage } from '@/adapters/local/indexedDbStorage'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { storageKindFor } from '../runtime/runtime'
import { announceDataChange } from './changeFeed'
import { getCompanionKey, getCompanionUrl, handleCompanionFollows, handleCompanionUnauthorized } from './companionDetect'
import type { RuntimeMode, StorageInterface, StorageKind } from '../types'

const instances = new Map<StorageKind, StorageInterface>()

/**
 * Resolves the storage adapter for a runtime mode. Instances are cached
 * per kind so every shell (room, simple, standalone) shares one adapter
 * and sees the same data. When boot detected a running companion
 * (docs/COMPANION.md), it takes the place of IndexedDB so every surface
 * shares the same on-disk dataset.
 */
export function getStorage(mode: RuntimeMode): StorageInterface {
  const kind = storageKindFor(mode)
  let storage = instances.get(kind)
  if (!storage) {
    const companionUrl = getCompanionUrl()
    storage =
      kind === 'local'
        ? companionUrl !== undefined
          ? // Only network callers carry a sync password (docs/COMPANION.md).
            createCompanionStorage(companionUrl, {
              key: getCompanionKey(),
              onUnauthorized: handleCompanionUnauthorized,
              onFollows: handleCompanionFollows,
              // Sibling windows (the wallpaper behind the desktop window) refresh on this.
              onWrite: announceDataChange,
            })
          : createIndexedDbStorage()
        : createMemoryStorage()
    instances.set(kind, storage)
  }
  return storage
}
