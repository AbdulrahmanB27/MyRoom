export interface ProgressRingProps {
  /** 0–100. */
  pct: number
  size?: number
  strokeWidth?: number
  /** CSS color reference for the arc, e.g. 'var(--color-habits)'. */
  accent?: string
  /** Small line under the percentage, e.g. 'done'. */
  hint?: string
  /** What sits in the middle instead of the percentage ('4/6'); '' for nothing (a small ring beside its figure). */
  center?: string
  /** What it measures, for screen readers ("Habits done today"). */
  label?: string
}

/**
 * Determinate donut: the at-a-glance "how is this period going" mark. The
 * track is the line colour; the arc moves to a new value in 500ms, at
 * once with reduced motion (`ring-arc` in index.css).
 */
export function ProgressRing({
  pct,
  size = 108,
  strokeWidth = 11,
  accent = 'var(--color-ink)',
  hint,
  center,
  label,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)))
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const middle = center ?? `${clamped}%`
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={center ? `${center}, ${clamped}%` : `${clamped}%`}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-line)"
          strokeWidth={strokeWidth}
        />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={accent}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - clamped / 100)}
            className="ring-arc"
          />
        )}
      </svg>
      {(middle || hint) && (
        <span aria-hidden className="absolute inset-0 flex flex-col items-center justify-center">
          {middle && (
            <span className={size < 72 ? 'text-xs leading-none font-semibold' : 'text-lg leading-none font-semibold'}>
              {middle}
            </span>
          )}
          {hint && <span className="mt-1 text-2xs text-ink-soft">{hint}</span>}
        </span>
      )}
    </div>
  )
}
