import { CircleCheck, Target, Trash2 } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState, IconButton, LoadingState, ReorderGrip } from '@/design/components'
import { showToast } from '@/design/toasts'
import { useDragReorder } from '@/design/useDragReorder'
import { GoalCard } from '../components/GoalCard'
import { deleteGoalAsked, goalsChanged, quoteTitle, useGoalsRevision, useGoalsService } from '../hooks/useGoals'
import type { GoalSummary } from '../services/goals.service'

export function GoalsActiveView() {
  const service = useGoalsService()
  const revision = useGoalsRevision()
  // Re-read in place: a change or a drop must not blink the list out.
  const summaries = useAsyncValue(() => service.goalSummaries('active'), [service, revision], { keepPrevious: true })
  const byId = new Map((summaries ?? []).map((summary) => [summary.goal.id, summary]))
  // Your order: Roadmaps and the other lists follow it.
  const { order, itemProps, handleProps } = useDragReorder({
    ids: (summaries ?? []).map((summary) => summary.goal.id),
    onReorder: async (ids) => {
      await service.reorderGoals(ids)
      goalsChanged()
    },
  })

  // Reached: off this list and onto Completed — with a moment to take it back.
  async function complete({ goal }: GoalSummary) {
    await service.setGoalStatus(goal.id, 'completed')
    goalsChanged()
    showToast({
      message: `Completed ${quoteTitle(goal.title)}`,
      action: { label: 'Undo', run: () => service.setGoalStatus(goal.id, 'active').then(goalsChanged) },
    })
  }

  if (summaries === undefined) return <LoadingState />
  if (summaries.length === 0) {
    return (
      <EmptyState
        icon={Target}
        accent="var(--color-goals)"
        title="No goals on the wall yet"
        description="Name one above. Break it into steps when you're ready, and steps into smaller ones — the next one stays visible."
      />
    )
  }
  return (
    <div className="space-y-2">
      {order.map((id) => {
        const summary = byId.get(id)
        if (!summary) return null
        return (
          <GoalCard
            key={id}
            summary={summary}
            item={itemProps(id)}
            grip={<ReorderGrip name={summary.goal.title} className="-ml-1.5 h-5 w-5" {...handleProps(id)} />}
            actions={
              <>
                <IconButton size="sm" label="Mark goal completed" tipAlign="end" onClick={() => void complete(summary)}>
                  <CircleCheck className="size-4" />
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
        )
      })}
    </div>
  )
}
