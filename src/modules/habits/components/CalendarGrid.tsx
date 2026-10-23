import { Check, StickyNote } from 'lucide-react'
import { formatDayLabel, parseDateKey, todayKey } from '@/core/utils/dates'
import { cn } from '@/design/cn'
import { DAY_COLOR_ACCENT, DAY_COLOR_LABEL } from '../schema'
import type { CalendarDay } from '../services/habits.service'

const WEEKDAYS_MONDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WEEKDAYS_SUNDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** What a day's button says to a screen reader: the day, then what the cell shows. */
function dayLabel(cell: CalendarDay, isToday: boolean, focused: boolean): string {
  const parts = [formatDayLabel(cell.date)]
  if (isToday) parts.push('today')
  if (cell.dayColor) parts.push(DAY_COLOR_LABEL[cell.dayColor].toLowerCase())
  if (focused) {
    if (cell.focusedDone) parts.push('done')
  } else if (cell.totalCount > 0) {
    parts.push(`${cell.doneCount} of ${cell.totalCount} done`)
  }
  if (cell.hasNote) parts.push('has a note')
  return parts.join(', ')
}

/**
 * A month at a glance, drawn like the Calendar module's month: the day's
 * number at the top left (today in a filled circle), the day colour as a
 * tint, completion as a small bar along the bottom, a note marker at the
 * top right. Clarity over density (docs/build-plans/PHASE_3_HABITS_BUILD_PLAN.md).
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
    <div className="@container">
      <div className="grid grid-cols-7 gap-1">
        {weekdays.map((weekday) => (
          <span key={weekday} className="pb-1 text-center text-2xs font-medium text-ink-faint">
            {weekday}
          </span>
        ))}
        {Array.from({ length: firstWeekday }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {cells.map((cell) => {
          const isToday = cell.date === today
          const isFuture = cell.date > today
          const tint = cell.dayColor ? DAY_COLOR_ACCENT[cell.dayColor] : undefined
          return (
            <button
              key={cell.date}
              type="button"
              disabled={isFuture}
              onClick={() => onSelectDay(cell.date)}
              aria-label={dayLabel(cell, isToday, focused)}
              aria-current={isToday ? 'date' : undefined}
              className={cn(
                'relative flex min-h-14 min-w-0 flex-col items-stretch rounded-control border p-1 text-left transition-colors duration-150 @md:min-h-[5.25rem]',
                // Days still to come can't be logged yet: drawn quieter, and not a button you can press.
                isFuture
                  ? 'cursor-default border-line text-ink-faint'
                  : 'cursor-pointer border-line bg-surface hover:border-line-strong',
              )}
              style={tint ? { backgroundColor: `color-mix(in srgb, ${tint} 16%, var(--color-surface))` } : undefined}
            >
              <span
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center self-start rounded-full text-xs tabular-nums',
                  isToday && 'bg-[color:var(--color-habits)] font-semibold text-surface',
                )}
              >
                {Number(cell.date.slice(-2))}
              </span>
              {/* The note mark: an icon where the cell has room, a dot on a phone, where today's circle fills the corner. */}
              {cell.hasNote && (
                <>
                  <StickyNote aria-hidden className="absolute top-1.5 right-1.5 hidden size-3 text-ink-faint @md:block" />
                  <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-ink-faint @md:hidden" />
                </>
              )}
              {focused ? (
                cell.focusedDone && (
                  <Check
                    aria-hidden
                    className="mt-auto size-4 self-end"
                    style={{ color: 'var(--color-habits)' }}
                  />
                )
              ) : (
                cell.totalCount > 0 &&
                cell.doneCount > 0 && (
                  <span aria-hidden className="mx-0.5 mt-auto mb-0.5 block h-1 overflow-hidden rounded-full bg-line">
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
            </button>
          )
        })}
      </div>
    </div>
  )
}
