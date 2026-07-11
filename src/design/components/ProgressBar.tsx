import { cn } from '../cn'

export interface ProgressBarProps {
  value: number
  max: number
  /** CSS color reference for the fill, e.g. 'var(--color-goals)'. */
  accent?: string
  className?: string
}

/** Thin determinate progress bar driven by design tokens. */
export function ProgressBar({ value, max, accent = 'var(--color-ink)', className }: ProgressBarProps) {
  const pct = max > 0 ? Math.round((Math.min(value, max) / max) * 100) : 0
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-surface-2', className)}
    >
      <div
        className="h-full rounded-full transition-[width] duration-300"
        style={{ width: `${pct}%`, backgroundColor: accent }}
      />
    </div>
  )
}
