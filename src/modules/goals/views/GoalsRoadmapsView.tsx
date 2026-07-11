import { Map as MapIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { EmptyState, Panel, ProgressBar } from '@/design/components'
import { MilestoneList } from '../components/MilestoneList'
import { useGoalsService } from '../hooks/useGoals'

/** Every active roadmap at a glance; check steps off in place. */
export function GoalsRoadmapsView() {
  const service = useGoalsService()
  const base = useModuleBasePath('goals')
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const summaries = useAsyncValue(() => service.goalSummaries('active'), [service, version])
  const milestonesByGoal = useAsyncValue(
    async () => {
      const goals = await service.listGoals('active')
      const entries = await Promise.all(goals.map(async (goal) => [goal.id, await service.listMilestones(goal.id)] as const))
      return new Map(entries)
    },
    [service, version],
  )

  if (summaries === undefined || milestonesByGoal === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (summaries.length === 0) {
    return (
      <EmptyState
        icon={MapIcon}
        accent="var(--color-goals)"
        title="No roadmaps yet"
        description="Create a goal and add milestones — the ordered path shows up here."
      />
    )
  }
  return (
    <div className="space-y-4">
      {summaries.map(({ goal, doneCount, totalCount }) => (
        <Panel key={goal.id} className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <Link
              to={`${base}/goal/${goal.id}`}
              className="truncate text-sm font-semibold underline-offset-4 hover:underline"
            >
              {goal.title}
            </Link>
            {totalCount > 0 && (
              <span className="text-xs whitespace-nowrap text-ink-soft tabular-nums">
                {doneCount}/{totalCount}
              </span>
            )}
          </div>
          {totalCount > 0 && <ProgressBar value={doneCount} max={totalCount} accent="var(--color-goals)" />}
          <MilestoneList goalId={goal.id} milestones={milestonesByGoal.get(goal.id) ?? []} onChanged={refresh} />
        </Panel>
      ))}
    </div>
  )
}
