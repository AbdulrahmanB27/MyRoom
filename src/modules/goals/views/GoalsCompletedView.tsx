import { RotateCcw, Trash2, Trophy } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState, IconButton, LoadingState } from '@/design/components'
import { showToast } from '@/design/toasts'
import { GoalCard } from '../components/GoalCard'
import { deleteGoalAsked, goalsChanged, quoteTitle, useGoalsRevision, useGoalsService } from '../hooks/useGoals'
import type { GoalSummary } from '../services/goals.service'

export function GoalsCompletedView() {
  const service = useGoalsService()
  const revision = useGoalsRevision()
  const summaries = useAsyncValue(() => service.goalSummaries('completed'), [service, revision], { keepPrevious: true })

  // Back to Active; Undo puts it back here with the day it was really reached.
  async function reactivate({ goal }: GoalSummary) {
    await service.setGoalStatus(goal.id, 'active')
    goalsChanged()
    showToast({
      message: `${quoteTitle(goal.title)} is active again`,
      action: {
        label: 'Undo',
        run: () => service.setGoalStatus(goal.id, 'completed', goal.completedAt).then(goalsChanged),
      },
    })
  }

  if (summaries === undefined) return <LoadingState />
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
    <div className="space-y-2">
      {summaries.map((summary) => (
        <GoalCard
          key={summary.goal.id}
          summary={summary}
          actions={
            <>
              <IconButton
                size="sm"
                label="Make it active again"
                tipAlign="end"
                onClick={() => void reactivate(summary)}
              >
                <RotateCcw className="size-4" />
              </IconButton>
              <IconButton
                size="sm"
                tone="danger"
                label="Delete goal"
                tipAlign="end"
                onClick={() => void deleteGoalAsked(service, summary.goal, summary.stepCount)}
              >
                <Trash2 className="size-4" />
              </IconButton>
            </>
          }
        />
      ))}
    </div>
  )
}
