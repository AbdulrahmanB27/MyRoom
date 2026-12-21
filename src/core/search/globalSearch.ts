import type { ModuleItemRef, ModuleManifest, StorageInterface } from '../types'

export interface GlobalSearchHit {
  module: ModuleManifest
  item: ModuleItemRef
}

const PER_MODULE_LIMIT = 6

/**
 * Fans a query out to every module that declares the search capability.
 * Pure over its inputs so it tests without the app registry; a module
 * that throws is skipped rather than sinking the whole search.
 */
export async function globalSearch(
  manifests: readonly ModuleManifest[],
  storage: StorageInterface,
  text: string,
): Promise<GlobalSearchHit[]> {
  const needle = text.trim()
  if (!needle) return []
  const searchable = manifests.filter((manifest) => manifest.capabilities?.search)
  const batches = await Promise.all(
    searchable.map(async (module) => {
      try {
        const items = await module.capabilities!.search!(storage, needle)
        return items.slice(0, PER_MODULE_LIMIT).map((item) => ({ module, item }))
      } catch {
        return []
      }
    }),
  )
  return batches.flat()
}
