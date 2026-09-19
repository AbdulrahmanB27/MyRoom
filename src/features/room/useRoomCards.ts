import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import type { RoomCardContent, StorageInterface } from '@/core/types'

/**
 * Live hotspot text from modules that declare the roomCard capability
 * (e.g. Quotes pins the board quote onto the quote board). Refreshed
 * whenever the wallpaper comes back to the front, so pinning a new
 * quote shows on the board the moment the overlay closes.
 */
export function useRoomCards(storage: StorageInterface, enabled = true): Record<string, RoomCardContent> {
  const location = useLocation()
  const wallpaperInFront = location.pathname === '/room'
  const [cards, setCards] = useState<Record<string, RoomCardContent>>({})
  // …and whenever another window (the desktop app's window) wrote data.
  const dataRevision = useRemoteChanges((state) => state.data)

  useEffect(() => {
    if (!enabled || !wallpaperInFront) return
    let cancelled = false
    const sources = registry.getAll().filter((module) => module.supportsHub && module.capabilities?.roomCard)
    void Promise.all(
      sources.map(async (module) => {
        const card = await module.capabilities!.roomCard!(storage).catch(() => undefined)
        return [module.id, card] as const
      }),
    ).then((entries) => {
      if (cancelled) return
      setCards(Object.fromEntries(entries.filter((entry): entry is [string, RoomCardContent] => Boolean(entry[1]))))
    })
    return () => {
      cancelled = true
    }
  }, [storage, wallpaperInFront, enabled, dataRevision])

  return cards
}
