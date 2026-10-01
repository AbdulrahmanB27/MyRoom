import { AlertCircle } from 'lucide-react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createTasksService } from '../services/tasks.service'

/** The Today count, by the Today tab's own rule, plus what waits on Later. */
export function TasksWidget() {
  const storage = useStorage()
  const overview = useAsyncValue(() => createTasksService(storage).getWidgetOverview(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{overview?.today ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">
        to do today{overview === undefined ? '' : ` · ${overview.later} later`}
      </span>
      {overview !== undefined && overview.overdue > 0 && (
        <span className="mt-2 flex items-center gap-1 text-xs" style={{ color: 'var(--color-quotes)' }}>
          <AlertCircle className="size-3" />
          {overview.overdue} overdue
        </span>
      )}
    </span>
  )
}
