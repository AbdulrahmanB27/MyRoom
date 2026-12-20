import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { ProgressBar } from '@/design/components'
import { createGoalsService } from '../services/goals.service'

export function GoalsWidget() {
  const storage = useStorage()
  const overview = useWidgetValue(() => createGoalsService(storage).getWidgetOverview(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{overview?.activeCount ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">{overview?.activeCount === 1 ? 'active goal' : 'active goals'}</span>
      {overview?.featured && (
        <span className="mt-2 block space-y-1.5">
          <span className="block truncate text-xs font-medium">{overview.featured.title}</span>
          {overview.featured.display !== overview.featured.title && (
            <span className="block truncate text-xs text-ink-soft">{overview.featured.display}</span>
          )}
          {overview.featured.stepCount > 0 && (
            <span className="flex items-center gap-2">
              <ProgressBar
                value={overview.featured.percent}
                max={100}
                accent="var(--color-goals)"
                label="Goal progress"
                className="flex-1"
              />
              <span className="text-xs text-ink-soft tabular-nums">{overview.featured.percent}%</span>
            </span>
          )}
        </span>
      )}
    </span>
  )
}
