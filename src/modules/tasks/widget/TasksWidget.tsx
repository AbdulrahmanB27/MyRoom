import { AlertCircle } from 'lucide-react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createTasksService } from '../services/tasks.service'

export function TasksWidget() {
  const storage = useStorage()
  const overview = useAsyncValue(() => createTasksService(storage).getWidgetOverview(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{overview?.dueToday ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">
        due today{overview === undefined ? '' : ` · ${overview.openCount} open`}
      </span>
      {overview !== undefined && overview.criticalCount > 0 && (
        <span className="mt-2 flex items-center gap-1 text-xs" style={{ color: 'var(--color-quotes)' }}>
          <AlertCircle className="size-3" />
          {overview.criticalCount} high priority
        </span>
      )}
    </span>
  )
}
