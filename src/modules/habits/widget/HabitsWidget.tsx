import { MoonStar } from 'lucide-react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createHabitsService } from '../services/habits.service'

const dayColorDot: Record<string, string> = {
  green: 'var(--color-habits)',
  red: 'var(--color-quotes)',
}

export function HabitsWidget() {
  const storage = useStorage()
  const overview = useAsyncValue(() => createHabitsService(storage).getWidgetOverview(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">
        {overview ? `${overview.doneCount}/${overview.totalCount}` : '–'}
      </span>
      <span className="mt-0.5 block text-xs text-ink-soft">done today</span>
      <span className="mt-2 flex items-center gap-2 text-xs text-ink-soft/80">
        {overview?.dayColor && (
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full" style={{ backgroundColor: dayColorDot[overview.dayColor] }} />
            {overview.dayColor} day
          </span>
        )}
        {overview?.sleepLogged && (
          <span className="flex items-center gap-1">
            <MoonStar className="size-3" /> sleep logged
          </span>
        )}
      </span>
    </span>
  )
}
