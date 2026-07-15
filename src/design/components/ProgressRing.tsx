export interface ProgressRingProps {
  /** 0–100. */
  pct: number
  size?: number
  strokeWidth?: number
  /** CSS color reference for the arc, e.g. 'var(--color-habits)'. */
  accent?: string
  /** Small line under the percentage, e.g. 'done'. */
  hint?: string
}

/** Determinate donut: the at-a-glance "how is this period going" mark. */
export function ProgressRing({
  pct,
  size = 108,
  strokeWidth = 11,
  accent = 'var(--color-ink)',
  hint,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, pct))
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-surface-2)"
          strokeWidth={strokeWidth}
        />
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
          className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg leading-none font-semibold tabular-nums">{clamped}%</span>
        {hint && <span className="mt-1 text-[10px] text-ink-soft">{hint}</span>}
      </span>
    </div>
  )
}
