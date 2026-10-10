import { Map as MapIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { EmptyState, Panel, ProgressBar } from '@/design/components'
import { StepList } from '../components/StepList'
import { useGoalsService } from '../hooks/useGoals'

/** Every active roadmap at a glance; check steps off in place. */
export function GoalsRoadmapsView() {
  const service = useGoalsService()
  const base = useModuleBasePath('goals')
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  // Re-read in place: ticking a step must not collapse every roadmap back to Loading.
  const details = useAsyncValue(() => service.goalDetails('active'), [service, version], { keepPrevious: true })

  if (details === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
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
              className="truncate text-sm font-semibold underline-offset-4 hover:underline"
            >
              {goal.title}
            </Link>
            {stepCount > 0 && (
              <span className="text-xs whitespace-nowrap text-ink-soft tabular-nums">{percent}%</span>
            )}
          </div>
          {stepCount > 0 && <ProgressBar value={percent} max={100} accent="var(--color-goals)" label="Goal progress" />}
          <StepList goalId={goal.id} steps={steps} onChanged={refresh} />
        </Panel>
      ))}
    </div>
  )
}
