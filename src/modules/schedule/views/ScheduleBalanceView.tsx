import { Scale } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState, Panel, SectionHeader } from '@/design/components'
import { useScheduleService } from '../hooks/useSchedule'
import { formatHours } from '../utils/time'

/**
 * Actual vs ideal hours per category over the last 7 days — the payoff
 * view. Bars share one scale so the gaps read at a glance.
 */
export function ScheduleBalanceView() {
  const service = useScheduleService()
  const balance = useAsyncValue(() => service.getBalance(7), [service])

  if (!balance) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }

  const rows = balance.rows.filter((row) => row.actualHours > 0 || row.idealHours > 0)
  const max = Math.max(1, ...rows.map((row) => Math.max(row.actualHours, row.idealHours)))

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Balance"
        description={`Last 7 days · ${balance.coveragePct}% of hours logged${
          balance.avgSleepMinutes !== undefined ? ` · ${formatHours(balance.avgSleepMinutes)} avg sleep` : ''
        }`}
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={Scale}
          accent="var(--color-schedule)"
          title="Nothing to compare yet"
          description="Paint a few days and sketch your ideal — the gap between them lands here."
        />
      ) : (
        <Panel className="space-y-4 p-4">
          {rows.map(({ category, actualHours, idealHours }) => {
            const delta = actualHours - idealHours
            return (
              <div key={category.id} className="space-y-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
                    {category.name}
                    {category.archived && <span className="text-xs font-normal text-ink-soft/70">(archived)</span>}
                  </span>
                  <span className="text-xs text-ink-soft tabular-nums">
                    {actualHours}h of {idealHours}h ideal
                    {idealHours > 0 && delta !== 0 && (
                      <span className={delta > 0 ? ' text-ink-soft/70' : ''}>
                        {' '}
                        ({delta > 0 ? '+' : ''}
                        {delta}h)
                      </span>
                    )}
                  </span>
                </div>
                <div className="space-y-0.5">
                  <div className="h-2.5 overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${(actualHours / max) * 100}%`, backgroundColor: category.color, opacity: 0.9 }}
                    />
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-2/60">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${(idealHours / max) * 100}%`, backgroundColor: category.color, opacity: 0.35 }}
                    />
                  </div>
                </div>
              </div>
            )
          })}
          <p className="text-xs text-ink-soft/80">Strong bar: actual. Faint bar: ideal.</p>
        </Panel>
      )}
    </div>
  )
}
