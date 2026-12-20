import { Check } from 'lucide-react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { useWidgetWrite } from '@/core/hooks/widgetActions'
import { celebrate } from '@/core/settings/celebrations'
import { createSettingsService } from '@/core/settings/settingsService'
import { ProgressBar } from '@/design/components'
import { cn } from '@/design/cn'
import { showNotice } from '@/design/dialogs'
import { showToast } from '@/design/toasts'
import { useTasksService } from '../hooks/useTasks'
import type { TasksWidgetOverview } from '../services/tasks.service'
import { tasksSettingsDefaults, type TasksSettings } from '../settings'
import { quoted } from '../utils/quoted'
import { completeWidgetTask } from './actions'

/**
 * The Today count, by the Today tab's own rule, what waits on Later, how far
 * through today you are — and what's next: the first three on Today, in the
 * order the Today tab is set to, an overdue one marked in the danger colour.
 * Only on an interactive surface do the dots become buttons.
 */
export function TasksWidget() {
  const storage = useStorage()
  const service = useTasksService()
  const actions = useWidgetWrite()
  const overview = useWidgetValue(async () => {
    const settings = await createSettingsService(storage).getModuleSettings('tasks', tasksSettingsDefaults)
    return service.getWidgetOverview({ order: (settings as TasksSettings).todayOrder })
  }, [storage, service, actions.revision])
  const planned = overview ? overview.today + overview.doneToday : 0

  function finish(task: TasksWidgetOverview['next'][number], button: HTMLButtonElement) {
    void actions.run(async () => {
      const undo = await completeWidgetTask(service, task)
      if (!undo) return
      showToast({
        message: `${quoted(task.title)} done`,
        action: {
          label: 'Undo',
          run: () => undo().catch(() => showNotice('Couldn’t undo completion', 'Reopen the task from Done.')),
        },
      })
      if (button.isConnected) celebrate(button)
    })
  }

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
              {actions.enabled ? (
                <button
                  type="button"
                  aria-label={`Complete ${task.title}`}
                  aria-disabled={actions.busy}
                  className={cn(
                    'group/check relative flex size-2 shrink-0 cursor-pointer items-center justify-center rounded-full border',
                    'before:absolute before:-inset-1 hover:bg-surface-2 focus-visible:outline-current aria-disabled:cursor-wait',
                    task.overdue ? 'border-danger text-danger' : 'border-ink-soft',
                  )}
                  onClick={(event) => finish(task, event.currentTarget)}
                >
                  <Check aria-hidden strokeWidth={3} className="size-2 opacity-0 group-hover/check:opacity-100 group-focus-visible/check:opacity-100" />
                </button>
              ) : (
                <span
                  aria-hidden
                  className={cn(
                    'size-2 shrink-0 rounded-full',
                    // The ring from the ink, which glass re-points: it reads on any desktop picture.
                    task.overdue ? 'bg-danger' : 'border border-[color:color-mix(in_oklab,var(--color-ink-soft)_55%,transparent)]',
                  )}
                />
              )}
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
