import { Check, StickyNote } from 'lucide-react'
import { parseDateKey, todayKey } from '@/core/utils/dates'
import { cn } from '@/design/cn'
import type { CalendarDay } from '../services/habits.service'

const WEEKDAYS_MONDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WEEKDAYS_SUNDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const dayColorBg: Record<string, string> = {
  green: 'color-mix(in srgb, var(--color-habits) 18%, transparent)',
  red: 'color-mix(in srgb, var(--color-quotes) 18%, transparent)',
}

/**
 * A month at a glance: day color as background, completion as a small
 * bar, note markers. Clarity over density (docs/build-plans/PHASE_3_HABITS_BUILD_PLAN.md).
 */
export function CalendarGrid({ cells, focused, onSelectDay, weekStartsOn = 'monday' }: {
  cells: CalendarDay[]
  /** True when the grid is focused on a single habit. */
  focused: boolean
  onSelectDay: (date: string) => void
  weekStartsOn?: 'monday' | 'sunday'
}) {
  if (cells.length === 0) return null
  const today = todayKey()
  const weekdays = weekStartsOn === 'sunday' ? WEEKDAYS_SUNDAY : WEEKDAYS_MONDAY
  // offset of the 1st of the month from the configured week start
  const day = parseDateKey(cells[0].date).getDay()
  const firstWeekday = weekStartsOn === 'sunday' ? day : (day + 6) % 7

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5">
        {weekdays.map((day) => (
          <span key={day} className="pb-1 text-center text-[11px] font-medium text-ink-soft/80">
            {day}
          </span>
        ))}
        {Array.from({ length: firstWeekday }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {cells.map((cell) => {
          const dayNumber = Number(cell.date.slice(-2))
          const isToday = cell.date === today
          const isFuture = cell.date > today
          return (
            <button
              key={cell.date}
              type="button"
              disabled={isFuture}
              onClick={() => onSelectDay(cell.date)}
              aria-label={`Open ${cell.date}`}
              className={cn(
                'relative flex aspect-square flex-col items-center justify-center rounded-control border text-sm transition-colors duration-150',
                isToday ? 'border-line-strong font-semibold' : 'border-line',
                isFuture ? 'opacity-35' : 'hover:border-line-strong',
              )}
              style={{ background: cell.dayColor ? dayColorBg[cell.dayColor] : 'var(--color-surface)' }}
            >
              <span>{dayNumber}</span>
              {focused ? (
                cell.focusedDone && (
                  <Check className="absolute right-1 bottom-1 size-3.5" style={{ color: 'var(--color-habits)' }} />
                )
              ) : (
                cell.totalCount > 0 &&
                cell.doneCount > 0 && (
                  <span className="absolute right-1.5 bottom-1 left-1.5 h-1 overflow-hidden rounded-full bg-line/60">
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${Math.round((cell.doneCount / cell.totalCount) * 100)}%`,
                        backgroundColor: 'var(--color-habits)',
                      }}
                    />
                  </span>
                )
              )}
              {cell.hasNote && (
                <StickyNote className="absolute top-1 right-1 size-3 text-ink-soft/70" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
