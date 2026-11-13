import { formatDayLabel, formatShortDate } from '@/core/utils/dates'
import { accentWash } from '@/design/color'
import { cn } from '@/design/cn'
import { HOURS_PER_DAY, type ScheduleCategory } from '../schema'
import type { DayLog } from '../services/schedule.service'
import { formatHour } from '../utils/time'
import { HourPaintColumn } from './HourPaintColumn'

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/**
 * A week as 7 × 24 painted cells, read-only: a day's header opens it.
 * All seven fit a phone — the cells narrow and the headers drop to a
 * letter and a date. `fill` shares out the height it is given instead of
 * fixed rows (a full view's panel); `selected` marks the day shown beside it.
 */
export function WeekGrid({ days, categories, today, onPick, selected, fill = false }: {
  days: DayLog[]
  categories: ScheduleCategory[]
  today: string
  onPick: (date: string) => void
  selected?: string
  fill?: boolean
}) {
  const row = fill ? 'min-h-0 flex-1' : 'h-4 md:h-5'
  return (
    <div className={cn('flex gap-1 sm:gap-1.5', fill && 'h-full')}>
      {/* Under the day headers (h-10 and mb-1): the hour labels, every three hours. */}
      <div aria-hidden className={cn('shrink-0 pt-11', fill && 'flex flex-col')}>
        {Array.from({ length: HOURS_PER_DAY }, (_, hour) => (
          <div key={hour} className={cn(row, 'flex items-center justify-end')}>
            <span className="text-2xs leading-none text-ink-faint tabular-nums">
              {hour % 3 === 0 ? formatHour(hour) : ''}
            </span>
          </div>
        ))}
      </div>
      {days.map((day, index) => {
        const isToday = day.date === today
        const isFuture = day.date > today
        const isSelected = day.date === selected
        const logged = day.slots.filter((slot) => slot !== null).length
        return (
          <div key={day.date} className={cn('min-w-0 flex-1', fill && 'flex flex-col')}>
            <button
              type="button"
              onClick={() => onPick(day.date)}
              disabled={isFuture}
              aria-label={`${formatDayLabel(day.date)}${isFuture ? '' : ` — ${logged}h logged`}`}
              aria-pressed={selected === undefined ? undefined : isSelected}
              className={cn(
                'mb-1 flex h-10 w-full shrink-0 flex-col items-center justify-center rounded-control text-xs leading-4 font-medium transition-colors',
                // Today stands out on a well — or, beside a day shown, in ink: the well is the shown day's then.
                isSelected || isToday ? 'text-ink' : isFuture ? 'text-ink-faint' : 'text-ink-soft',
                isToday && selected === undefined && 'bg-surface-2',
                !isFuture && !isSelected && 'hover:bg-surface-2 hover:text-ink',
              )}
              style={
                isSelected
                  ? {
                      backgroundColor: accentWash('var(--color-schedule)'),
                      boxShadow: 'inset 0 0 0 1px color-mix(in oklab, var(--color-schedule) 45%, transparent)',
                    }
                  : undefined
              }
            >
              <span className="sm:hidden">{DAY_LABELS[index][0]}</span>
              <span className="max-sm:hidden">{DAY_LABELS[index]}</span>
              <span className="text-2xs font-normal text-ink-faint tabular-nums">
                <span className="sm:hidden">{Number(day.date.slice(8))}</span>
                <span className="max-sm:hidden">{formatShortDate(day.date)}</span>
              </span>
            </button>
            <div className={cn(fill && 'min-h-0 flex-1')}>
              <HourPaintColumn
                slots={day.slots}
                categories={categories}
                brush={null}
                size={fill ? 'fill' : 'week'}
                future={isFuture}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
