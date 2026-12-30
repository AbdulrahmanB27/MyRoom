import { useState, type ReactNode } from 'react'
import { Button, Panel, ProgressBar, SegmentedControl } from '../components'
import { formatNumber } from './shared'

/** The pieces a report of several charts is laid out from. */

/** A row of headline numbers inside a panel. */
export function Stats({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-x-5 gap-y-4">{children}</div>
}

export function Section({ title, action, note, children }: { title: string; action?: ReactNode; note?: ReactNode; children: ReactNode }) {
  return (
    <Panel className="min-w-0 space-y-4">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        {action}
      </div>
      {children}
      {note && <p className="text-xs leading-relaxed text-ink-soft">{note}</p>}
    </Panel>
  )
}

interface RangeProps {
  days: readonly number[]
  value: number
  onChange: (days: number) => void
  accent: string
  /** What 0 days is called. */
  all?: string
}

export function RangePicker({ days, value, onChange, accent, all = 'All' }: RangeProps) {
  return (
    <SegmentedControl aria-label="Period" activation="auto" accent={accent} value={String(value)} onChange={(next) => onChange(Number(next))}
      options={days.map((n) => ({ value: String(n), label: n === 0 ? all : n === 365 ? '1y' : n + 'd' }))} />
  )
}

export interface Ranked { key: string; name: string; value: number; detail?: ReactNode }

/** Names in order with a bar each: the largest fills it. */
export function RankList({ rows, format = formatNumber, accent, limit = 8, label }: {
  rows: Ranked[]
  format?: (value: number) => string
  accent: string
  limit?: number
  label: string
}) {
  const [all, setAll] = useState(false)
  const max = Math.max(0, ...rows.map((row) => row.value))
  const min = Math.min(0, ...rows.map((row) => row.value))
  const shown = all ? rows : rows.slice(0, limit)
  return (
    <div className="space-y-3">
      <ol className="space-y-3" aria-label={label}>
        {shown.map((row) => (
          <li key={row.key} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 wrap-anywhere">{row.name}</span>
              <span className="shrink-0 font-semibold tabular-nums">{format(row.value)}</span>
            </div>
            {min < 0 ? (
              <div aria-hidden className="relative h-1.5 rounded-full bg-surface-2">
                <span className="absolute inset-y-0 rounded-full" style={{
                  left: (Math.min(0, row.value) - min) / (max - min) * 100 + '%',
                  width: Math.abs(row.value) / (max - min) * 100 + '%',
                  backgroundColor: row.value < 0 ? 'var(--color-danger)' : accent,
                }} />
                <span className="absolute -inset-y-0.5 border-l border-ink-faint" style={{ left: -min / (max - min) * 100 + '%' }} />
              </div>
            ) : <ProgressBar value={row.value} max={max} accent={accent} label={row.name} />}
            {row.detail && <p className="text-xs text-ink-soft">{row.detail}</p>}
          </li>
        ))}
      </ol>
      {rows.length > limit && <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>
        {all ? 'Show fewer' : `Show all ${rows.length}`}
      </Button>}
    </div>
  )
}
