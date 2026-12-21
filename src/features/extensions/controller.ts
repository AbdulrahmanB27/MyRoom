import { useEffect } from 'react'
import { create } from 'zustand'
import { registry } from '@/core/registry/registry'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { announceSettingsChange, useRemoteChanges } from '@/core/storage/changeFeed'
import { inTurn } from '@/core/storage/writeQueue'
import type { StorageInterface } from '@/core/types'
import { extensionManifest } from './manifest'
import { extensionService, type Installation } from './service'

interface Extensions {
  rows: Installation[]
  removed: Installation[]
  skipped: number
  ready: boolean
  error: boolean
}

export const useExtensions = create<Extensions>(() => ({ rows: [], removed: [], skipped: 0, ready: false, error: false }))

// Preserve the identity of every unchanged component, especially a form open in another window.
const manifests = new Map<string, { key: string; manifest: ReturnType<typeof extensionManifest> }>()

export function refreshExtensions(storage: StorageInterface) {
  return inTurn(storage, 'extension-registry', async () => {
    try {
      const snapshot = await extensionService(storage).list()
      const enabled = snapshot.rows.filter((row) => row.enabled)
      const next = enabled.map(({ id, definition }) => {
        const key = JSON.stringify(definition)
        const cached = manifests.get(id)
        if (cached?.key === key) return cached.manifest
        const manifest = extensionManifest(definition)
        manifests.set(id, { key, manifest })
        return manifest
      })
      const current = registry.snapshot().filter((item) => item.category === 'extension')
      if (current.length !== next.length || current.some((item, i) => item !== next[i])) registry.replaceExtensions(next)
      for (const id of manifests.keys()) if (!enabled.some((row) => row.id === id)) manifests.delete(id)
      useExtensions.setState({ ...snapshot, ready: true, error: false })
    } catch {
      useExtensions.setState({ ready: true, error: true })
    }
  })
}

export async function changeExtensions(storage: StorageInterface, change: () => Promise<unknown>) {
  await change()
  announceSettingsChange()
  await refreshExtensions(storage)
}

export function useExtensionController() {
  const storage = useStorage()
  const revision = useRemoteChanges((state) => state.settings)
  useEffect(() => {
    void refreshExtensions(storage)
  }, [storage, revision])
}
