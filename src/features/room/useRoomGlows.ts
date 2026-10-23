import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { registry } from '@/core/registry/registry'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import type { StorageInterface } from '@/core/types'

/**
 * What a lit module means, said in words wherever it shows: a hotspot's
 * name, a tile's or dock button's tooltip and accessible name. A module
 * lights itself for today: Habits in the day's colour, Calendar in today's
 * first event's, Schedule in the colour of today's plan — each time, there
 * is something on today.
 */
export const GLOW_REASON = 'something on today'

/**
 * Live hotspot glows from modules that declare the roomGlow capability
 * (e.g. Habits tints its hotspot with today's day color). Refreshed
 * whenever the wallpaper comes back to the front — closing an overlay
 * after coloring the day shows the new glow immediately.
 */
export function useRoomGlows(storage: StorageInterface): Record<string, string> {
  const location = useLocation()
  const wallpaperInFront = location.pathname === '/room'
  const [glows, setGlows] = useState<Record<string, string>>({})
  // …and whenever another window (the desktop app's window) wrote data.
  const dataRevision = useRemoteChanges((state) => state.data)

  useEffect(() => {
    if (!wallpaperInFront) return
    let cancelled = false
    const sources = registry.getAll().filter((module) => module.supportsHub && module.capabilities?.roomGlow)
    void Promise.all(
      sources.map(async (module) => {
        const color = await module.capabilities!.roomGlow!(storage).catch(() => undefined)
        return [module.id, color] as const
      }),
    ).then((entries) => {
      if (cancelled) return
      setGlows(Object.fromEntries(entries.filter((entry): entry is [string, string] => Boolean(entry[1]))))
    })
    return () => {
      cancelled = true
    }
  }, [storage, wallpaperInFront, dataRevision])

  return glows
}
