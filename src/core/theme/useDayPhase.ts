import { useEffect, useState } from 'react'
import { dayPhase, type DayPhase } from './daylight'

/** The current wallpaper phase, kept fresh while `active`. */
export function useDayPhase(active: boolean): DayPhase {
  const [phase, setPhase] = useState<DayPhase>(() => dayPhase())

  useEffect(() => {
    if (!active) return
    const tick = () => setPhase(dayPhase())
    tick()
    const timer = window.setInterval(tick, 60_000)
    // Catch up after the wallpaper was paused (no ticks while suspended).
    const wake = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', wake)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [active])

  return phase
}
