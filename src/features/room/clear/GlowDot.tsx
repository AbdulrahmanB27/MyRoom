import { cn } from '@/design/cn'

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
