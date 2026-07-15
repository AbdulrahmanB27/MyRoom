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
    return () => window.clearInterval(timer)
  }, [active])

  return phase
}
