import { cn } from '../cn'

export interface SparklineProps {
  /** Oldest first; the last is now. */
  values: number[]
  /** The line's colour — and, with `tone="quiet"`, only the end dot's. */
  accent: string
  /** 'accent' (default): the line in the accent. 'quiet': a quiet line, the accent only on now (in a StatTile). */
  tone?: 'accent' | 'quiet'
  /** Height in px; it takes the width it's given. Default 32. */
  height?: number
  /** A name makes it an image for screen readers ('Done per day, last 14 days'); without one it's decoration. */
  label?: string
  /** A wash of the accent under the line. */
  area?: boolean
  className?: string
}

/** Room kept round the line so the end dot and its ring aren't cut. */
const PAD = 5

/**
 * A trend in a line, no axes: the 2px line, round at its joins, an
 * optional 10% wash under it, and now as an 8px dot ringed in the
 * surface. Drawn in a 100-wide box stretched to fit (the stroke keeps its
 * width); the dot is a separate element so stretching never makes it an
 * oval. Decoration unless it's given a `label` — its numbers belong in
 * the tile or text beside it.
 */
export function Sparkline({
  values,
  accent,
  tone = 'accent',
  height = 32,
  label,
  area = false,
  className,
}: SparklineProps) {
  const points = values.length === 1 ? [values[0], values[0]] : values
  if (points.length === 0) return null
  const max = Math.max(...points)
  const min = Math.min(...points)
  const span = max - min || 1
  const inner = height - PAD * 2
  const at = (value: number, index: number) => ({
    x: (index / (points.length - 1)) * 100,
    y: PAD + (max === min ? inner / 2 : inner - ((value - min) / span) * inner),
  })
  const coords = points.map(at)
  const line = coords.map(({ x, y }) => `${x},${y}`).join(' ')
  const last = coords[coords.length - 1]
  const stroke = tone === 'quiet' ? 'var(--color-ink-faint)' : accent

  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('relative block w-full', className)}
      style={{ height }}
    >
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="block size-full overflow-visible">
        {area && (
          <polygon points={`0,${height} ${line} 100,${height}`} fill={accent} fillOpacity={0.1} stroke="none" />
        )}
        <polyline
          points={line}
          fill="none"
          stroke={stroke}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="absolute size-2 -translate-1/2 rounded-full ring-2 ring-surface"
        style={{ left: `${last.x}%`, top: last.y, backgroundColor: accent }}
      />
    </span>
  )
}
