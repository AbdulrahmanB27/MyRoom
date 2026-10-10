import { AlertCircle } from 'lucide-react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { ProgressBar } from '@/design/components'
import { createTasksService } from '../services/tasks.service'

/** The Today count, by the Today tab's own rule, what waits on Later, and how far through today you are. */
export function TasksWidget() {
  const storage = useStorage()
  const overview = useWidgetValue(() => createTasksService(storage).getWidgetOverview(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{overview?.today ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">
        to do today{overview === undefined ? '' : ` · ${overview.later} later`}
      </span>
      {overview !== undefined && overview.today + overview.doneToday > 0 && (
        <span className="mt-2 flex items-center gap-2">
          <ProgressBar
            value={overview.doneToday}
            max={overview.today + overview.doneToday}
            accent="var(--color-tasks)"
            label="Today's tasks"
            className="flex-1"
          />
          <span className="text-xs text-ink-soft tabular-nums">
            {Math.round((overview.doneToday / (overview.today + overview.doneToday)) * 100)}%
          </span>
        </span>
      )}
      {overview !== undefined && overview.overdue > 0 && (
        <span className="mt-2 flex items-center gap-1 text-xs" style={{ color: 'var(--color-quotes)' }}>
          <AlertCircle className="size-3" />
          {overview.overdue} overdue
        </span>
      )}
    </span>
  )
}
