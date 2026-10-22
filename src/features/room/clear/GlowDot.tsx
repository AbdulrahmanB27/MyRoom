import { cn } from '@/design/cn'

/**
 * What a lit tile or dock button means, said in words in its tooltip and
 * its accessible name. A module lights itself for today (roomGlow): Habits
 * in the day's colour, Calendar in today's first event's, Schedule in the
 * colour of today's plan — each time, there is something on today.
 */
export const GLOW_REASON = 'something on today'

/**
 * The badge on a lit tile or dock button: a still dot in the colour the
 * module chose, ringed in the glass so it stands clear of the icon and the
 * accent line — a deliberate mark, not a flicker.
 */
export function GlowDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('absolute size-2 rounded-full ring-2 ring-[var(--color-glass)]', className)}
      style={{ backgroundColor: color }}
    />
  )
}
