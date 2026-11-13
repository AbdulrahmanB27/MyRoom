import { CircleCheck, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { formatShortDate, todayKey } from '@/core/utils/dates'
import { Button, IconButton, ProgressBar, type ReorderItemProps } from '@/design/components'
import { cn } from '@/design/cn'
import { showToast } from '@/design/toasts'
import { completeGoal, deleteGoalAsked, goalsChanged, quoteTitle, useGoalsService } from '../hooks/useGoals'
import type { GoalDetail } from '../services/goals.service'
import { openSteps, type StepNode } from '../services/steps'
import { StepCheckbox } from './StepList'

/** Next steps a tile shows; the rest wait on the goal's own page. */
const NEXT = 3

const stepsWord = (n: number) => `${n} ${n === 1 ? 'step' : 'steps'}`

/**
 * A goal on the full view's board: its name and why, how far along it is,
 * and the next steps to tick off right there — a step ticked leaves the
 * tile (with an Undo) and the one after it moves up. The title opens the
 * goal; complete, delete and the grip as on its card in Active.
 */
export function GoalTile({ detail, item, grip }: {
  detail: GoalDetail
  /** On a board dragged into order: the tile's part (useDragReorder's itemProps) and its grip, before the title. */
  item?: ReorderItemProps
  grip?: ReactNode
}) {
  const service = useGoalsService()
  const base = useModuleBasePath('goals')
  const { goal, steps, percent, stepCount } = detail
  const open = openSteps(steps)
  const shown = open.slice(0, NEXT)
  const doneCount = countDone(steps)
  const to = `${base}/goal/${goal.id}`
  const late = goal.targetDate !== undefined && goal.targetDate < todayKey()

  async function tick(id: string, title: string) {
    await service.toggleMilestone(id)
    goalsChanged()
    showToast({
      message: `Ticked off ${quoteTitle(title)}`,
      action: { label: 'Undo', run: () => service.toggleMilestone(id).then(goalsChanged) },
    })
  }

  return (
    <article {...item} className="flex min-w-0 flex-col gap-3 rounded-panel border border-line bg-surface p-4">
      <header className="flex items-start gap-2">
        {grip}
        <div className="min-w-0 flex-1">
          <Link
            to={to}
            className="line-clamp-2 text-base leading-snug font-semibold text-ink underline-offset-4 [overflow-wrap:anywhere] hover:underline"
          >
            {goal.title}
          </Link>
          {goal.vision && <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{goal.vision}</p>}
        </div>
        <div className="-my-1.5 -mr-1.5 flex shrink-0 items-center gap-0.5">
          <IconButton size="sm" label="Mark goal completed" tipAlign="end" onClick={() => void completeGoal(service, goal)}>
            <CircleCheck className="size-4" />
          </IconButton>
          <IconButton
            size="sm"
            tone="danger"
            label="Delete goal"
            tipAlign="end"
            onClick={() => void deleteGoalAsked(service, goal, stepCount)}
          >
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      </header>

      {stepCount > 0 && (
        <div className="space-y-1.5">
          <ProgressBar value={percent} max={100} accent="var(--color-goals)" label={`${goal.title} progress`} />
          <div className="flex items-baseline justify-between gap-3 text-xs tabular-nums">
            <span className="text-ink-soft">
              <span className="font-medium text-ink">{percent}%</span> · {doneCount} of {stepsWord(stepCount)} done
            </span>
            {goal.targetDate && (
              <span className={cn('whitespace-nowrap', late ? 'text-danger' : 'text-ink-faint')}>
                {late ? 'was due' : 'by'} {formatShortDate(goal.targetDate)}
              </span>
            )}
          </div>
        </div>
      )}

      {shown.length > 0 ? (
        <div className="-mx-1.5 flex-1">
          <h4 className="px-1.5 text-xs font-medium text-ink-soft">Next {shown.length === 1 ? 'step' : 'steps'}</h4>
          <ul className="mt-0.5">
            {shown.map(({ node, parent }) => (
              <li
                key={node.step.id}
                className="flex items-start gap-1 rounded-control px-1.5 transition-colors duration-150 hover:bg-surface-2/60"
              >
                <StepCheckbox node={node} onToggle={() => void tick(node.step.id, node.step.title)} />
                <span className="min-w-0 flex-1 py-1.5 text-sm [overflow-wrap:anywhere] pointer-coarse:py-2.5">
                  {node.step.title}
                  {parent && <span className="text-xs text-ink-faint"> · {parent.title}</span>}
                </span>
              </li>
            ))}
          </ul>
          {open.length > shown.length && (
            <Link
              to={to}
              className="mt-1 inline-block px-1.5 text-xs text-ink-soft underline-offset-4 hover:text-ink hover:underline"
            >
              {stepsWord(open.length - shown.length)} more on the roadmap
            </Link>
          )}
        </div>
      ) : stepCount > 0 ? (
        // Every step ticked: the goal itself is the one thing left to tick.
        <div className="flex flex-1 items-end justify-between gap-3">
          <p className="text-sm text-ink-soft">Every step is done.</p>
          <Button size="sm" onClick={() => void completeGoal(service, goal)}>
            <CircleCheck className="size-4" /> Mark it reached
          </Button>
        </div>
      ) : (
        <div className="flex flex-1 items-end justify-between gap-3">
          <p className="text-sm text-ink-soft">No steps yet{goal.targetDate ? ` · by ${formatShortDate(goal.targetDate)}` : ''}</p>
          <Link
            to={to}
            className="text-sm font-medium text-ink-soft underline-offset-4 hover:text-ink hover:underline"
          >
            Plan the first step →
          </Link>
        </div>
      )}
    </article>
  )
}

/** Steps done, sub-steps included — counted as `stepCount` counts them. */
function countDone(nodes: StepNode[]): number {
  return nodes.reduce((sum, node) => sum + (node.done ? 1 : 0) + countDone(node.children), 0)
}
