import { Check, Target } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState, ReorderGrip } from '@/design/components'
import { useDragReorder } from '@/design/useDragReorder'
import { GoalCard } from '../components/GoalCard'
import { useGoalsService } from '../hooks/useGoals'
import { useGoalsOutletContext } from './GoalsLayout'

export function GoalsActiveView() {
  const service = useGoalsService()
  const { createdAt } = useGoalsOutletContext()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  // Re-read in place: a change or a drop must not blink the list out.
  const summaries = useAsyncValue(() => service.goalSummaries('active'), [service, version], { keepPrevious: true })
  const byId = new Map((summaries ?? []).map((summary) => [summary.goal.id, summary]))
  // Your order: Roadmaps and the other lists follow it.
  const { order, itemProps, handleProps } = useDragReorder({
    ids: (summaries ?? []).map((summary) => summary.goal.id),
    onReorder: async (ids) => {
      await service.reorderGoals(ids)
      refresh()
    },
  })

  useEffect(() => {
    if (createdAt > 0) refresh()
  }, [createdAt])

  if (summaries === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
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
    <div className="space-y-3">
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
              <button
                type="button"
                data-tip="Mark the goal completed" data-tip-align="end"
                aria-label="Mark goal completed"
                onClick={async () => {
                  await service.setGoalStatus(summary.goal.id, 'completed')
                  refresh()
                }}
                className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-[color:var(--color-goals)]"
              >
                <Check className="size-4" />
              </button>
            }
          />
        )
      })}
    </div>
  )
}
