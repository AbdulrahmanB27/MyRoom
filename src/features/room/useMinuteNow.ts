import { useEffect, useState } from 'react'

/**
 * The current time, refreshed on every minute boundary — what the room's
 * clocks (and clear mode's widget cards, at midnight) run on.
 */
export function useMinuteNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    // Land the first update on the minute boundary, then tick per minute.
    let interval: ReturnType<typeof setInterval> | undefined
    const align = setTimeout(() => {
      tick()
      interval = setInterval(tick, 60_000)
    }, (60 - new Date().getSeconds()) * 1000)
    // A paused wallpaper (desktop app behind a fullscreen app) wakes with
    // a stale minute; catch up the moment it is visible again.
    const wake = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', wake)
    return () => {
      clearTimeout(align)
      if (interval) clearInterval(interval)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])
  return now
}
