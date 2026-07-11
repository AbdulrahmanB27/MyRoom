import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { ProgressBar } from '@/design/components'
import { createGoalsService } from '../services/goals.service'

export function GoalsWidget() {
  const storage = useStorage()
  const overview = useAsyncValue(() => createGoalsService(storage).getWidgetOverview(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{overview?.activeCount ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">active goals</span>
      {overview?.featured && (
        <span className="mt-2 block space-y-1.5">
          <span className="block truncate text-xs font-medium">{overview.featured.title}</span>
          <span className="block truncate text-xs text-ink-soft/80">{overview.featured.display}</span>
          {overview.featured.totalCount > 0 && (
            <ProgressBar
              value={overview.featured.doneCount}
              max={overview.featured.totalCount}
              accent="var(--color-goals)"
            />
          )}
        </span>
      )}
    </span>
  )
}
