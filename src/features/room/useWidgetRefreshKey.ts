import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { dateKey } from '@/core/utils/dates'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { useMinuteNow } from './useMinuteNow'

// Bursts (typing in another window, several quick adds) settle into one refresh.
const REFRESH_DEBOUNCE_MS = 1000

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
  const data = useRemoteChanges((state) => state.data)
  const added = useQuickAdd((state) => state.added)
  const day = dateKey(useMinuteNow())
  const [returns, setReturns] = useState(0)
  const last = useRef(pathname)
  useEffect(() => {
    if (pathname === '/room' && last.current !== '/room') setReturns((count) => count + 1)
    last.current = pathname
  }, [pathname])
  const wanted = `${data}:${added}:${returns}:${day}`
  const [key, setKey] = useState(wanted)
  useEffect(() => {
    const timer = setTimeout(() => setKey(wanted), REFRESH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [wanted])
  return key
}
