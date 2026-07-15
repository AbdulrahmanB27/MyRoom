/**
 * Browser storage durability. IndexedDB is origin storage: the browser may
 * evict it under disk pressure unless the origin is marked persistent, and
 * "clear browsing data" always wipes it. This module requests the persistent
 * flag and reports status; real insurance is the backup file.
 */

export interface StorageStatus {
  /** False when the StorageManager API is unavailable (e.g. file://). */
  supported: boolean
  persisted?: boolean
  usageBytes?: number
  quotaBytes?: number
}

function hasStorageManager(): boolean {
  return typeof navigator !== 'undefined' && 'storage' in navigator && Boolean(navigator.storage)
}

/**
 * Ask the browser to exempt this origin from automatic eviction. Safe to
 * call every boot: it's a no-op once granted. Browsers grant it silently
 * based on engagement or installed-app status — never a permission popup.
 */
export async function requestPersistentStorage(): Promise<boolean | undefined> {
  try {
    if (!hasStorageManager() || typeof navigator.storage.persist !== 'function') return undefined
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return undefined
  }
}

export async function getStorageStatus(): Promise<StorageStatus> {
  if (!hasStorageManager()) return { supported: false }
  const status: StorageStatus = { supported: true }
  try {
    if (typeof navigator.storage.persisted === 'function') {
      status.persisted = await navigator.storage.persisted()
    }
    if (typeof navigator.storage.estimate === 'function') {
      const { usage, quota } = await navigator.storage.estimate()
      status.usageBytes = usage
      status.quotaBytes = quota
    }
  } catch {
    // status stays partial; the settings row degrades gracefully
  }
  return status
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
