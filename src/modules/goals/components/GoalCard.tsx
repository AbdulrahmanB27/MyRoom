import { CalendarRange, ChevronRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatShortDate } from '@/core/utils/dates'
import { Card, ProgressBar, Tag, type ReorderItemProps } from '@/design/components'
import type { GoalSummary } from '../services/goals.service'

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

  return (
    <Card
      {...item}
      interactive
      role="button"
      tabIndex={0}
      onClick={() => navigate(`${base}/goal/${goal.id}`)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) navigate(`${base}/goal/${goal.id}`)
      }}
      className="flex cursor-pointer gap-2 p-4"
    >
      {grip}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">{goal.title}</h3>
            {goal.vision && <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{goal.vision}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
            {actions}
          </div>
        </div>
        {stepCount > 0 && (
          <div className="mt-3 flex items-center gap-3">
            <ProgressBar
              value={percent}
              max={100}
              accent="var(--color-goals)"
              label="Goal progress"
              className="flex-1"
            />
            <span className="text-xs whitespace-nowrap text-ink-soft tabular-nums">{percent}%</span>
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {nextMilestone && (
            <span className="flex min-w-0 items-center gap-1 text-xs text-ink-soft">
              <ChevronRight className="size-3 shrink-0" style={{ color: 'var(--color-goals)' }} />
              <span className="truncate">Next: {nextMilestone.title}</span>
            </span>
          )}
          {goal.targetDate && (
            <Tag className="ml-auto gap-1">
              <CalendarRange className="size-3" />
              {formatShortDate(goal.targetDate)}
            </Tag>
          )}
        </div>
      </div>
    </Card>
  )
}
