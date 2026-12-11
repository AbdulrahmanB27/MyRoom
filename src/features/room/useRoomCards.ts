import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import type { ModuleManifest, RoomCardContent, StorageInterface } from '@/core/types'

type Capabilities = NonNullable<ModuleManifest['capabilities']>

/**
 * What each module that declares a capability has to say for the room —
 * by module id; one with nothing to say is left out. Refreshed whenever
 * the wallpaper comes back to the front, so what was just changed shows
 * the moment the overlay closes.
 */
function useFromModules<K extends 'roomCard' | 'roomCount'>(
  capability: K,
  storage: StorageInterface,
  enabled: boolean,
): Record<string, NonNullable<Awaited<ReturnType<NonNullable<Capabilities[K]>>>>> {
  type Said = NonNullable<Awaited<ReturnType<NonNullable<Capabilities[K]>>>>
  const location = useLocation()
  const wallpaperInFront = location.pathname === '/room'
  const [said, setSaid] = useState<Record<string, Said>>({})
  // …and whenever another window (the desktop app's window) wrote data.
  const dataRevision = useRemoteChanges((state) => state.data)

  useEffect(() => {
    if (!enabled || !wallpaperInFront) return
    let cancelled = false
    const sources = registry.getAll().filter((module) => module.supportsHub && module.capabilities?.[capability])
    void Promise.all(
      sources.map(async (module) => {
        const ask = module.capabilities![capability] as (storage: StorageInterface) => Promise<Said | undefined>
        return [module.id, await ask(storage).catch(() => undefined)] as const
      }),
    ).then((entries) => {
      if (cancelled) return
      setSaid(Object.fromEntries(entries.filter((entry): entry is [string, Said] => entry[1] !== undefined)))
    })
    return () => {
      cancelled = true
    }
  }, [capability, storage, wallpaperInFront, enabled, dataRevision])

  return said
}

/**
 * Live hotspot text from modules that declare the roomCard capability
 * (e.g. Quotes pins the board quote onto the quote board).
 */
export function useRoomCards(storage: StorageInterface, enabled = true): Record<string, RoomCardContent> {
  return useFromModules('roomCard', storage, enabled)
}

/** How many of its things each module that can count them holds (the number on a 3D room's box of ideas). */
export function useRoomCounts(storage: StorageInterface, enabled = true): Record<string, { count: number; label: string }> {
  return useFromModules('roomCount', storage, enabled)
}
