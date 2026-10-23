import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatShortDate } from '@/core/utils/dates'
import { formatDate } from '@/core/utils/formatDate'
import { ProgressBar, type ReorderItemProps } from '@/design/components'
import type { GoalSummary } from '../services/goals.service'

/** A goal in a list: a flat row like every module's (no shadow — that lifts only while dragged), opened by a click. */
export function GoalCard({ summary, actions, item, grip }: {
  summary: GoalSummary
  actions?: ReactNode
  /** In a list dragged into order: the card's part (useDragReorder's itemProps) and its grip, at the left. */
  item?: ReorderItemProps
  grip?: ReactNode
}) {
  const navigate = useNavigate()
  const base = useModuleBasePath('goals')
  const { goal, percent, stepCount, nextMilestone } = summary
  // A reached goal is whole, whatever steps were left open: a full bar and the day, no next step or target.
  const reached = goal.status === 'completed'
  const target = !reached && goal.targetDate
  const next = !reached && nextMilestone
  const unplanned = !reached && !goal.archived && stepCount === 0

  return (
    <div
      {...item}
      role="button"
      tabIndex={0}
      onClick={() => navigate(`${base}/goal/${goal.id}`)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) navigate(`${base}/goal/${goal.id}`)
      }}
      className={
        'flex cursor-pointer gap-2 rounded-panel border border-line bg-surface px-4 py-3 ' +
        'transition-colors duration-150 hover:border-line-strong motion-reduce:transition-none'
      }
    >
      {grip}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {/* Two lines, then clipped: a goal is named in a phrase, and a phone shows the phrase. */}
            <h3 className="line-clamp-2 text-sm font-medium text-ink [overflow-wrap:anywhere]">{goal.title}</h3>
            {goal.vision && <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{goal.vision}</p>}
          </div>
          {actions && (
            // Centred on the title's first line, without making a one-line card taller.
            <div className="-my-1.5 -mr-1.5 flex shrink-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
              {actions}
            </div>
          )}
        </div>
        {(reached || stepCount > 0) && (
          <div className="mt-2.5 flex items-center gap-3">
            <ProgressBar value={reached ? 100 : percent} max={100} accent="var(--color-goals)" label="Goal progress" className="flex-1" />
            <span className="text-xs whitespace-nowrap text-ink-faint tabular-nums">
              {reached ? `Completed${goal.completedAt ? ` ${formatDate(goal.completedAt)}` : ''}` : `${percent}%`}
            </span>
          </div>
        )}
        {/* One quiet line: what comes next (or that nothing is planned yet), and when it's for. */}
        {(next || unplanned || target) && (
          <div className="mt-1.5 flex items-baseline gap-3 text-xs">
            {next ? (
              <span className="min-w-0 flex-1 truncate text-ink-soft">Next: {next.title}</span>
            ) : (
              <span className="min-w-0 flex-1 text-ink-faint">{unplanned && 'No steps yet — open it to plan the first one'}</span>
            )}
            {target && <span className="whitespace-nowrap text-ink-faint">by {formatShortDate(target)}</span>}
          </div>
        )}
      </div>
    </div>
  )
}
