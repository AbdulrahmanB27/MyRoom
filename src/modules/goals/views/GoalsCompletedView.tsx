import { RotateCcw, Trophy } from 'lucide-react'
import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState } from '@/design/components'
import { GoalCard } from '../components/GoalCard'
import { useGoalsService } from '../hooks/useGoals'

export function GoalsCompletedView() {
  const service = useGoalsService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const summaries = useAsyncValue(() => service.goalSummaries('completed'), [service, version])

  if (summaries === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (summaries.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        accent="var(--color-goals)"
        title="Nothing completed yet"
        description="Goals you reach will stay here — proof the wall works."
      />
    )
  }
  return (
    <div className="space-y-3">
      {summaries.map((summary) => (
        <GoalCard
          key={summary.goal.id}
          summary={summary}
          actions={
            <button
              type="button"
              data-tip="Make it active again" data-tip-align="end"
              aria-label="Reactivate goal"
              onClick={async () => {
                await service.setGoalStatus(summary.goal.id, 'active')
                refresh()
              }}
              className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
            >
              <RotateCcw className="size-4" />
            </button>
          }
        />
      ))}
    </div>
  )
}
