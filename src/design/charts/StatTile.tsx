import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import type { IconComponent } from '@/core/types'
import { cn } from '../cn'
import { formatNumber } from './shared'
import { Sparkline } from './Sparkline'

export interface StatDelta {
  /** The change, signed: +3, -2. */
  value: number
  /** Against what: 'vs last week'. */
  period: string
  /** Which way is good: 'up' (default; more done), 'down' (fewer overdue), or 'neither'. */
  goodWhen?: 'up' | 'down' | 'neither'
  /** How the change reads: '+1h 30m'. Default: the signed number. */
  format?: (value: number) => string
}

export interface StatTileProps {
  /** What it counts, sentence case and no colon: 'Done this week'. */
  label: string
  /** The figure: a number (shown 1,284 / 12.9K) or text already formatted ('7h 30m'). */
  value: number | string
  /** A line under the figure: 'of 20 planned'. */
  hint?: ReactNode
  delta?: StatDelta
  /** A dozen recent values, oldest first, the last being now: drawn quiet with now in the accent. */
  trend?: number[]
  /** The module's accent, for the trend's now and the icon. */
  accent?: string
  icon?: IconComponent
  className?: string
}

/**
 * One headline number: what it counts, the figure (semibold, proportional
 * digits), an optional change against a named period, and an optional
 * trend line. The change says its direction with an arrow and its sign as
 * well as its colour — success when it went the good way, danger when not,
 * ink when neither — so colour is never the only cue. Unboxed: lay several
 * in a row inside a panel (a KPI row), never a card per number.
 */
export function StatTile({
  label,
  value,
  hint,
  delta,
  trend,
  accent = 'var(--color-ink)',
  icon: Icon,
  className,
}: StatTileProps) {
  const figure = typeof value === 'number' ? formatNumber(value) : value
  return (
    <div className={cn('min-w-0', className)}>
      <p className="flex items-center gap-1.5 text-xs text-ink-soft">
        {Icon && <Icon className="size-3.5 shrink-0" style={{ color: accent }} />}
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-0.5 text-2xl leading-tight font-semibold tracking-tight text-ink">{figure}</p>
      {delta && <Delta delta={delta} />}
      {hint && <p className="text-xs text-ink-faint">{hint}</p>}
      {/* A flat line of zeros says nothing a "0" doesn't: drawn once there's something to trace. */}
      {trend && trend.length > 1 && trend.some((value) => value !== 0) && (
        <Sparkline values={trend} accent={accent} tone="quiet" height={28} className="mt-1.5" />
      )}
    </div>
  )
}

function Delta({ delta }: { delta: StatDelta }) {
  const { value, period, goodWhen = 'up', format } = delta
  const direction = value > 0 ? 'up' : value < 0 ? 'down' : 'flat'
  const tone =
    direction === 'flat' || goodWhen === 'neither'
      ? 'text-ink-soft'
      : direction === goodWhen
        ? 'text-success'
        : 'text-danger'
  const Arrow = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus
  const sign = value > 0 ? '+' : value < 0 ? '−' : '±'
  const signed = format ? format(value) : `${sign}${formatNumber(Math.abs(value))}`
  return (
    <p className="flex items-center gap-1 text-xs">
      <span className={cn('inline-flex items-center gap-0.5 font-semibold', tone)}>
        <Arrow aria-hidden className="size-3.5" />
        {signed}
      </span>
      <span className="truncate text-ink-faint">{period}</span>
    </p>
  )
}
