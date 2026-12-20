import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { todayKey } from '@/core/utils/dates'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'

// Bursts (typing in another window, several quick adds) settle into one refresh.
const REFRESH_DEBOUNCE_MS = 1000

/** Room widgets, monitor lines, counts and glows all describe the same day and data. */
export function roomDataRevision(): string {
  return `${useRemoteChanges.getState().data}:${useQuickAdd.getState().added}:${todayKey()}`
}

/** Wake on local midnight, including a wallpaper that slept through it. */
export function subscribeRoomData(refresh: () => void): () => void {
  const stopData = useRemoteChanges.subscribe(refresh)
  const stopAdds = useQuickAdd.subscribe(refresh)
  let timer: ReturnType<typeof setTimeout>
  function schedule() {
    const now = new Date()
    const midnight = new Date(now)
    midnight.setHours(24, 0, 0, 0)
    timer = setTimeout(wake, midnight.getTime() - now.getTime())
  }
  function wake() {
    clearTimeout(timer)
    schedule()
    refresh()
  }
  schedule()
  document.addEventListener('visibilitychange', wake)
  return () => {
    stopData()
    stopAdds()
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', wake)
  }
}

export function useRoomDataRevision(): string {
  return useSyncExternalStore(subscribeRoomData, roomDataRevision)
}

/**
 * When the room's widgets should read their numbers again (useWidgetValue,
 * in place — they never remount): data written in another window or
 * announced here (a toast's Undo), a quick add here, every return to the
 * room from an overlay (where the data was probably just changed), and
 * midnight (today's counts start over). Clear mode's cards and a 3D
 * room's faces both keep time by it.
 */
export function useWidgetRefreshKey(): string {
  const { pathname } = useLocation()
  const revision = useRoomDataRevision()
  const [returns, setReturns] = useState(0)
  const last = useRef(pathname)
  useEffect(() => {
    if (pathname === '/room' && last.current !== '/room') setReturns((count) => count + 1)
    last.current = pathname
  }, [pathname])
  const wanted = `${revision}:${returns}`
  const [key, setKey] = useState(wanted)
  useEffect(() => {
    const timer = setTimeout(() => setKey(wanted), REFRESH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [wanted])
  return key
}
