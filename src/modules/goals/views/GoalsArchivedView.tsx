import { Archive, ArchiveRestore, Trash2 } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState, IconButton, LoadingState } from '@/design/components'
import { showToast } from '@/design/toasts'
import { GoalCard } from '../components/GoalCard'
import { deleteGoalAsked, goalsChanged, quoteTitle, useGoalsRevision, useGoalsService } from '../hooks/useGoals'
import type { GoalSummary } from '../services/goals.service'

export function GoalsArchivedView() {
  const service = useGoalsService()
  const revision = useGoalsRevision()
  const summaries = useAsyncValue(() => service.goalSummaries('archived'), [service, revision], { keepPrevious: true })

  async function restore({ goal }: GoalSummary) {
    await service.restoreGoal(goal.id)
    goalsChanged()
    showToast({
      message: `Restored ${quoteTitle(goal.title)}`,
      action: { label: 'Undo', run: () => service.archiveGoal(goal.id, goal.archivedAt).then(goalsChanged) },
    })
  }

  if (summaries === undefined) return <LoadingState />
  if (summaries.length === 0) {
    return (
      <EmptyState
        icon={Archive}
        accent="var(--color-goals)"
        title="Nothing archived"
        description="Goals you set aside stay preserved here."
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
              <IconButton size="sm" label="Restore — back onto the lists" tipAlign="end" onClick={() => void restore(summary)}>
                <ArchiveRestore className="size-4" />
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
