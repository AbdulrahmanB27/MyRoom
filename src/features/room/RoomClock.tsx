import { useEffect, useState } from 'react'
import type { RoomHotspot } from './roomConfig'

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function useMinuteTime(): string {
  const [now, setNow] = useState(() => timeFormat.format(new Date()))
  useEffect(() => {
    const tick = () => setNow(timeFormat.format(new Date()))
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

/**
 * The live clock on the monitor: a quiet glowing readout centered in the
 * dashboard hotspot, non-interactive so the hotspot underneath still opens.
 */
export function RoomClock({ hotspot }: { hotspot: RoomHotspot }) {
  const now = useMinuteTime()
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute flex items-center justify-center"
      style={{
        left: `${hotspot.x}%`,
        top: `${hotspot.y}%`,
        width: `${hotspot.w}%`,
        height: `${hotspot.h}%`,
        containerType: 'size',
      }}
    >
      <span
        className="font-medium whitespace-nowrap text-room-ink/90 tabular-nums"
        style={{
          fontSize: 'clamp(12px, 24cqh, 34px)',
          textShadow: '0 0 14px rgb(120 160 255 / 0.35), 0 1px 3px rgb(0 0 0 / 0.55)',
        }}
      >
        {now}
      </span>
    </span>
  )
}
