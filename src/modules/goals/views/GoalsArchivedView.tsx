import { Archive, ArchiveRestore, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { EmptyState } from '@/design/components'
import { GoalCard } from '../components/GoalCard'
import { useGoalsService } from '../hooks/useGoals'

export function GoalsArchivedView() {
  const service = useGoalsService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const summaries = useAsyncValue(() => service.goalSummaries('archived'), [service, version])

  if (summaries === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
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
    <div className="space-y-3">
      {summaries.map((summary) => (
        <GoalCard
          key={summary.goal.id}
          summary={summary}
          actions={
            <>
              <button
                type="button"
                data-tip="Restore to Active" data-tip-align="end"
                aria-label="Restore goal"
                onClick={async () => {
                  await service.restoreGoal(summary.goal.id)
                  refresh()
                }}
                className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
              >
                <ArchiveRestore className="size-4" />
              </button>
              <button
                type="button"
                data-tip="Delete permanently — can't be undone" data-tip-align="end"
                aria-label="Delete goal permanently"
                onClick={async () => {
                  if (
                    window.confirm(
                      `Delete "${summary.goal.title}" and its steps permanently? This cannot be undone.`,
                    )
                  ) {
                    await service.deleteGoal(summary.goal.id)
                    refresh()
                  }
                }}
                className="flex size-8 items-center justify-center rounded-control text-ink-soft/60 transition-colors duration-150 hover:bg-surface-2 hover:text-[color:var(--color-quotes)]"
              >
                <Trash2 className="size-4" />
              </button>
            </>
          }
        />
      ))}
    </div>
  )
}
