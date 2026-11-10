import { cn } from '../cn'
import { ProgressRing } from '../components/ProgressRing'
import { formatNumber } from './shared'

export interface RingStatProps {
  /** Done so far, e.g. 4 (habits ticked today). */
  value: number
  /** Out of, e.g. 6. */
  max: number
  /** What it counts, sentence case: 'Habits today'. */
  label: string
  /** A line under the figure: 'two to go'. */
  hint?: string
  /** The arc's colour: the module's accent. */
  accent: string
  /** The ring's size in px; default 56. */
  size?: number
  className?: string
}

/**
 * A share of a whole as a ring beside its figure: "4 of 6" with what it
 * counts above and an optional hint below. The ring shows the share at a
 * glance (its percentage inside from 64px up); the figure carries the
 * number. For one ratio against its whole — several in a row read as a
 * KPI row; a long list of ratios is better as ProgressBars.
 */
export function RingStat({ value, max, label, hint, accent, size = 56, className }: RingStatProps) {
  const pct = max > 0 ? (Math.min(value, max) / max) * 100 : 0
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <ProgressRing
        pct={pct}
        size={size}
        strokeWidth={Math.max(5, Math.round(size / 9))}
        accent={accent}
        center={size >= 64 ? undefined : ''}
        label={label}
      />
      <div className="min-w-0">
        <p className="truncate text-xs text-ink-soft">{label}</p>
        <p className="text-xl leading-tight font-semibold tracking-tight text-ink">
          {formatNumber(value)}
          <span className="text-sm font-medium text-ink-soft"> of {formatNumber(max)}</span>
        </p>
        {hint && <p className="truncate text-xs text-ink-faint">{hint}</p>}
      </div>
    </div>
  )
}
