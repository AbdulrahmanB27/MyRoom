import { cn } from '@/design/cn'
import type { WeekStart } from '../settings'
import { formatEventDate } from '../utils/format'
import type { Occurrence } from '../utils/occurrences'

const WEEKDAYS_MONDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WEEKDAYS_SUNDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Chips a day shows before the rest fold into "+N more". */
const CHIPS = 3

/**
 * A month on the wall: whole weeks, today circled, each day's events as
 * small chips in their colours. A day is one button — picking it lists
 * its events below the grid, where they open and where one is added.
 * Narrow (a phone, a slim overlay) the chips shrink to dots.
 */
export function MonthGrid({ month, days, byDay, today, selected, weekStartsOn, onSelect }: {
  /** 'YYYY-MM' being shown; the days of the weeks around it are dimmed. */
  month: string
  days: string[]
  byDay: Map<string, Occurrence[]>
  today: string
  selected?: string
  weekStartsOn: WeekStart
  onSelect: (day: string) => void
}) {
  const weekdays = weekStartsOn === 'sunday' ? WEEKDAYS_SUNDAY : WEEKDAYS_MONDAY
  return (
    <div className="@container">
      <div className="grid grid-cols-7 gap-1">
        {weekdays.map((weekday) => (
          <span key={weekday} className="pb-1 text-center text-[11px] font-medium text-ink-soft/80">
            {weekday}
          </span>
        ))}
        {days.map((day) => {
          const occurrences = byDay.get(day) ?? []
          const inMonth = day.startsWith(month)
          const shown = occurrences.length > CHIPS ? occurrences.slice(0, CHIPS - 1) : occurrences
          const more = occurrences.length - shown.length
          const count = occurrences.length
          const events = count ? ` — ${count} ${count === 1 ? 'event' : 'events'}` : ''
          return (
            <button
              key={day}
              type="button"
              onClick={() => onSelect(day)}
              aria-pressed={day === selected}
              aria-label={`${formatEventDate(day, today)}${day === today ? ', today' : ''}${events}`}
              className={cn(
                'flex min-h-14 min-w-0 flex-col items-stretch gap-0.5 rounded-control border p-1 text-left transition-colors duration-150 @md:min-h-[5.25rem]',
                inMonth ? 'bg-surface' : 'bg-surface-2/40 text-ink-soft/70',
                day === selected ? 'border-[color:var(--color-calendar)]' : 'border-line hover:border-line-strong',
              )}
              // The picked day: a two-pixel edge in the module's colour.
              style={day === selected ? { boxShadow: 'inset 0 0 0 1px var(--color-calendar)' } : undefined}
            >
              <span
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center self-start rounded-full text-xs tabular-nums',
                  day === today && 'bg-[color:var(--color-calendar)] font-semibold text-surface',
                )}
              >
                {Number(day.slice(8))}
              </span>
              {/* Wide enough: titled chips. */}
              <span className="hidden min-w-0 flex-col gap-0.5 @md:flex">
                {shown.map((occurrence) => (
                  <span
                    key={`${occurrence.event.id}:${occurrence.date}`}
                    className="block truncate rounded-[4px] px-1 text-[11px] leading-4 text-ink"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${occurrence.event.color} 16%, transparent)`,
                      boxShadow: `inset 2px 0 0 ${occurrence.event.color}`,
                    }}
                  >
                    {occurrence.event.title}
                  </span>
                ))}
                {more > 0 && <span className="px-1 text-[10px] leading-4 text-ink-soft">+{more} more</span>}
              </span>
              {/* Narrow: a dot per event, up to a handful. */}
              {count > 0 && (
                <span aria-hidden className="flex flex-wrap gap-0.5 px-0.5 @md:hidden">
                  {occurrences.slice(0, 4).map((occurrence) => (
                    <span
                      key={`${occurrence.event.id}:${occurrence.date}`}
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: occurrence.event.color }}
                    />
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
