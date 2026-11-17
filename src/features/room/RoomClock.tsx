import { cn } from '@/design/cn'
import { useMinuteNow } from './useMinuteNow'
import { anchorOf, type RoomHotspot } from './roomConfig'

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const shortDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

/**
 * The live clock on the monitor: a quiet glowing readout centered in the
 * dashboard hotspot, non-interactive so the hotspot underneath still opens.
 */
export function RoomClock({ hotspot }: { hotspot: RoomHotspot }) {
  const now = timeFormat.format(useMinuteNow())
  return (
    <span
      aria-hidden
      data-room-anchor={anchorOf(hotspot)}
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
        className="font-clock font-medium whitespace-nowrap text-room-ink tabular-nums"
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

/**
 * Clear mode's clock: the time over the date, sized for where it sits — a
 * glass tile, the dock (a narrow column or a row) or the first widget card.
 * Presentation only; the tile or button around it opens the dashboard.
 */
export function ClockFace({ variant }: { variant: 'tile' | 'dock' | 'card' }) {
  const now = useMinuteNow()
  return (
    <span className="flex flex-col items-center leading-none">
      <span
        className={cn(
          'font-clock font-light whitespace-nowrap tracking-tight tabular-nums',
          variant === 'tile' && 'text-[28px]',
          variant === 'dock' && 'text-[18px]',
          variant === 'card' && 'text-[34px]',
        )}
      >
        {timeFormat.format(now)}
      </span>
      <span
        className={cn(
          'whitespace-nowrap text-ink-soft',
          variant === 'tile' && 'mt-1.5 text-xs',
          variant === 'dock' && 'mt-1 text-2xs',
          variant === 'card' && 'mt-2 text-sm',
        )}
      >
        {(variant === 'card' ? longDate : shortDate).format(now)}
      </span>
    </span>
  )
}
