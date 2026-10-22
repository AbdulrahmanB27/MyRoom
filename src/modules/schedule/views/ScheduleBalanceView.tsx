import { Scale } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { EmptyState, LoadingState, Panel, SectionHeader } from '@/design/components'
import { useScheduleService } from '../hooks/useSchedule'
import { formatHours } from '../utils/time'

/**
 * Actual vs ideal hours per category over the last 7 days — the payoff
 * view. Bars share one scale so the gaps read at a glance. With no ideal
 * painted yet there is nothing to compare: just the hours, and the way
 * to the Ideal tab.
 */
export function ScheduleBalanceView() {
  const service = useScheduleService()
  const base = useModuleBasePath('schedule')
  const balance = useAsyncValue(() => service.getBalance(7), [service])

  if (!balance) return <LoadingState />

  const rows = balance.rows.filter((row) => row.actualHours > 0 || row.idealHours > 0)
  const max = Math.max(1, ...rows.map((row) => Math.max(row.actualHours, row.idealHours)))
  const hasIdeal = rows.some((row) => row.idealHours > 0)

  return (
    <div className="space-y-6">
      {/* Titled by its span — the tab already says Balance. */}
      <SectionHeader
        title="Last 7 days"
        description={`${balance.coveragePct}% of hours logged${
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
        <Panel className="space-y-4">
          {!hasIdeal && (
            <p className="text-sm text-ink-soft">
              No ideal day yet —{' '}
              <Link
                to={`${base}/ideal`}
                className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
              >
                paint one in Ideal
              </Link>{' '}
              to compare.
            </p>
          )}
          {rows.map(({ category, actualHours, idealHours }) => {
            const delta = actualHours - idealHours
            return (
              <div key={category.id} className="space-y-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-1.5 font-medium text-ink">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
                    <span className="truncate">{category.name}</span>
                    {category.archived && <span className="text-xs font-normal text-ink-faint">(archived)</span>}
                  </span>
                  <span className="shrink-0 text-xs text-ink-soft tabular-nums">
                    {!hasIdeal
                      ? `${actualHours}h`
                      : idealHours > 0
                        ? `${actualHours}h of ${idealHours}h ideal`
                        : `${actualHours}h · not in your ideal`}
                    {idealHours > 0 && delta !== 0 && (
                      <span className={delta > 0 ? 'text-ink-faint' : undefined}>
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
                  {hasIdeal && (
                    <div className="h-1.5 overflow-hidden rounded-full bg-surface-2/60">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(idealHours / max) * 100}%`, backgroundColor: category.color, opacity: 0.35 }}
                      />
                    </div>
                  )}
                </div>
              </div>
            )
          })}
          {hasIdeal && <p className="text-xs text-ink-faint">Strong bar: actual. Faint bar: ideal.</p>}
        </Panel>
      )}
    </div>
  )
}
