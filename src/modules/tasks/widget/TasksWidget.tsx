import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { createSettingsService } from '@/core/settings/settingsService'
import { ProgressBar } from '@/design/components'
import { cn } from '@/design/cn'
import { createTasksService } from '../services/tasks.service'
import { tasksSettingsDefaults, type TasksSettings } from '../settings'

/**
 * The Today count, by the Today tab's own rule, what waits on Later, how far
 * through today you are — and what's next: the first three on Today, in the
 * order the Today tab is set to, an overdue one marked in the danger colour.
 * Spans throughout: it sits inside the widget's button.
 */
export function TasksWidget() {
  const storage = useStorage()
  const overview = useWidgetValue(async () => {
    const settings = await createSettingsService(storage).getModuleSettings('tasks', tasksSettingsDefaults)
    return createTasksService(storage).getWidgetOverview({ order: (settings as TasksSettings).todayOrder })
  }, [storage])
  const planned = overview ? overview.today + overview.doneToday : 0
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{overview?.today ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">
        to do today
        {/* Overdue is counted in the number, so it reads as part of it: "1 of them overdue". */}
        {overview && overview.overdue > 0 && (
          <span className="text-danger">
            {' · '}
            {overview.overdue} of them overdue
          </span>
        )}
        {overview && ` · ${overview.later} later`}
      </span>
      {overview && planned > 0 && (
        <span className="mt-2 flex items-center gap-2">
          <ProgressBar
            value={overview.doneToday}
            max={planned}
            accent="var(--color-tasks)"
            label="Today's tasks"
            className="flex-1"
          />
          <span className="text-xs text-ink-soft tabular-nums">
            {Math.round((overview.doneToday / planned) * 100)}%
          </span>
        </span>
      )}
      {overview && overview.next.length > 0 && (
        <span className="mt-2.5 block space-y-1">
          {overview.next.map((task) => (
            <span key={task.id} className="flex items-center gap-2 text-xs text-ink">
              <span
                aria-hidden
                className={cn(
                  'size-2 shrink-0 rounded-full',
                  // The ring from the ink, which glass re-points: it reads on any desktop picture.
                  task.overdue ? 'bg-danger' : 'border border-[color:color-mix(in_oklab,var(--color-ink-soft)_55%,transparent)]',
                )}
              />
              <span className="min-w-0 truncate">
                {task.title}
                {task.overdue && <span className="sr-only"> (overdue)</span>}
              </span>
            </span>
          ))}
        </span>
      )}
    </span>
  )
}
