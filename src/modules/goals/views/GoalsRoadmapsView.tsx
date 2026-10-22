import { Map as MapIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { EmptyState, LoadingState, Panel, ProgressBar } from '@/design/components'
import { StepList } from '../components/StepList'
import { goalsChanged, useGoalsRevision, useGoalsService } from '../hooks/useGoals'

/** Every active roadmap at a glance; check steps off in place. */
export function GoalsRoadmapsView() {
  const service = useGoalsService()
  const base = useModuleBasePath('goals')
  const revision = useGoalsRevision()
  // Re-read in place: ticking a step must not collapse every roadmap back to Loading.
  const details = useAsyncValue(() => service.goalDetails('active'), [service, revision], { keepPrevious: true })

  if (details === undefined) return <LoadingState />
  if (details.length === 0) {
    return (
      <EmptyState
        icon={MapIcon}
        accent="var(--color-goals)"
        title="No roadmaps yet"
        description="Create a goal and add steps — the ordered path shows up here."
      />
    )
  }
  return (
    <div className="space-y-4">
      {details.map(({ goal, steps, percent, stepCount }) => (
        <Panel key={goal.id} className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <Link
              to={`${base}/goal/${goal.id}`}
              className="line-clamp-2 min-w-0 text-sm font-semibold underline-offset-4 [overflow-wrap:anywhere] hover:underline"
            >
              {goal.title}
            </Link>
            {stepCount > 0 && (
              <span className="text-xs whitespace-nowrap text-ink-faint tabular-nums">{percent}%</span>
            )}
          </div>
          {stepCount > 0 ? (
            <>
              <ProgressBar value={percent} max={100} accent="var(--color-goals)" label="Goal progress" />
              <StepList goalId={goal.id} steps={steps} onChanged={goalsChanged} />
            </>
          ) : (
            // No roadmap to tick through yet: the way in is the goal itself, where steps are added.
            <Link
              to={`${base}/goal/${goal.id}`}
              className="inline-block text-sm font-medium text-ink-soft underline-offset-4 hover:text-ink hover:underline"
            >
              Add the first step →
            </Link>
          )}
        </Panel>
      ))}
    </div>
  )
}
