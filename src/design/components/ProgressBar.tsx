import { cn } from '../cn'

export interface ProgressBarProps {
  value: number
  max: number
  /** CSS color reference for the fill, e.g. 'var(--color-goals)'. */
  accent?: string
  /** What the bar measures, for screen readers ("Today's tasks"). */
  label?: string
  className?: string
}

/**
 * Thin determinate progress bar driven by design tokens; the track is the
 * line colour, so an empty bar still shows on a card. Spans, not divs:
 * it sits inside widget buttons, where only phrasing content belongs.
 */
export function ProgressBar({ value, max, accent = 'var(--color-ink)', label, className }: ProgressBarProps) {
  const pct = max > 0 ? Math.round((Math.min(value, max) / max) * 100) : 0
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={`${pct}%`}
      className={cn('block h-1.5 w-full overflow-hidden rounded-full bg-line', className)}
    >
      <span
        className="block h-full rounded-full transition-[width] duration-300"
        style={{ width: `${pct}%`, backgroundColor: accent }}
      />
    </span>
  )
}
