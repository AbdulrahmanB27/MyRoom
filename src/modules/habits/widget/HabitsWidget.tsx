import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { createHabitsService } from '../services/habits.service'
import { DAY_COLOR_ACCENT } from '../schema'

export function HabitsWidget() {
  const storage = useStorage()
  const overview = useWidgetValue(() => createHabitsService(storage).getWidgetOverview(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">
        {overview ? `${overview.doneCount}/${overview.totalCount}` : '–'}
      </span>
      <span className="mt-0.5 block text-xs text-ink-soft">done today</span>
      <span className="mt-2 flex items-center gap-2 text-xs text-ink-soft/80">
        {overview?.dayColor && (
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full" style={{ backgroundColor: DAY_COLOR_ACCENT[overview.dayColor] }} />
            {overview.dayColor} day
          </span>
        )}
      </span>
    </span>
  )
}
