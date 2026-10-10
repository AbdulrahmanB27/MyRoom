import { MoonStar } from 'lucide-react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { createScheduleService } from '../services/schedule.service'
import { formatHours } from '../utils/time'

/** Today's column as a thin strip: the day filling up, hour by hour. */
export function ScheduleWidget() {
  const storage = useStorage()
  const overview = useWidgetValue(() => createScheduleService(storage).getWidgetOverview(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">
        {overview ? `${overview.loggedHours}h` : '–'}
      </span>
      <span className="mt-0.5 block text-xs text-ink-soft">logged today</span>
      <span className="mt-2 flex h-3 items-stretch gap-px" aria-hidden>
        {(overview?.colors ?? Array.from({ length: 24 }, () => null)).map((color, hour) => (
          <span
            key={hour}
            className="min-w-0 flex-1 rounded-[2px]"
            style={color ? { backgroundColor: color, opacity: 0.9 } : { backgroundColor: 'var(--color-line)', opacity: 0.45 }}
          />
        ))}
      </span>
      {overview?.sleepMinutes !== undefined && overview.sleepMinutes > 0 && (
        <span className="mt-2 flex items-center gap-1 text-xs text-ink-soft/80">
          <MoonStar className="size-3" /> {formatHours(overview.sleepMinutes)} sleep
        </span>
      )}
    </span>
  )
}
