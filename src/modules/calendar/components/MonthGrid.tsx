import type { CSSProperties } from 'react'
import { cn } from '@/design/cn'
import type { WeekStart } from '../settings'
import { compactTime, formatEventDate } from '../utils/format'
import { weekLines, type MonthLine, type Occurrence } from '../utils/occurrences'

const WEEKDAYS_MONDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WEEKDAYS_SUNDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Lines a day shows before the rest fold into "+N more". */
const CHIPS = 3

/**
 * How far a band reaches past its cell's content to the cell's edge (the p-1
 * padding and the border), and the gap-1 between two cells: a band crosses
 * both to join the next day into one stripe.
 */
const REACH = 5
const GAP = 4

/** An event's colour as a quiet opaque tint, so a band crossing a cell's edge hides the line beneath it. */
const tint = (color: string) => `color-mix(in srgb, ${color} 16%, var(--color-surface))`

/** One line of a day: a chip, a band across the days it covers, or room kept for one. */
function Line({ line }: { line: MonthLine }) {
  if (line === null || line.kind === 'under') return <span aria-hidden className="h-4 shrink-0" />
  const { event } = line.occurrence
  const startsHere = line.kind === 'chip' || !line.continuesBefore
  const time = startsHere && !event.allDay && event.startTime ? compactTime(event.startTime) : undefined
  const style: CSSProperties = { backgroundColor: tint(event.color) }
  if (startsHere) style.boxShadow = `inset 2px 0 0 ${event.color}`
  if (line.kind === 'band') {
    // Drawn once, from its first day in the row, as wide as the days it covers — out
    // to the cell's edge where it runs on into the next row (or came from the last one).
    const before = line.continuesBefore ? REACH : 0
    const after = line.continuesAfter ? REACH : 0
    style.width = `calc(${line.days * 100}% + ${(line.days - 1) * (2 * REACH + GAP) + before + after}px)`
    if (before) {
      style.marginLeft = -before
      style.paddingLeft = before + 4
    }
  }
  return (
    <span
      className={cn(
        'block h-4 shrink-0 truncate px-1 text-2xs leading-4 text-ink',
        // Over the days to its right, yet a click there still picks the day under it.
        line.kind === 'band' && 'pointer-events-none relative',
        startsHere && 'rounded-l-[4px]',
        (line.kind === 'chip' || !line.continuesAfter) && 'rounded-r-[4px]',
      )}
      style={style}
    >
      {time && <span className="mr-1 text-ink-soft tabular-nums">{time}</span>}
      {event.title}
    </span>
  )
}

/**
 * A month on the wall: whole weeks, today circled, each day's events as
 * small chips in their colours — a timed one with its time, an event over
 * several days as one band across them (all day and multi-day first, so a
 * band keeps its line). A day is one button — picking it lists its events
 * beside or under the grid, where they open and where one is added.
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
  // Each day's lines, and how many of them its week row shows: when any day of the row
  // overflows, every day folds at the same line, so a band never runs over a "+N more".
  const linesOf = new Map<string, { lines: MonthLine[]; visible: number }>()
  for (let start = 0; start < days.length; start += 7) {
    const week = days.slice(start, start + 7)
    const rows = weekLines(week, byDay)
    const visible = rows.some((lines) => lines.length > CHIPS) ? CHIPS - 1 : CHIPS
    rows.forEach((lines, index) => linesOf.set(week[index], { lines, visible }))
  }

  return (
    <div className="@container">
      <div className="grid grid-cols-7 gap-1">
        {weekdays.map((weekday) => (
          <span key={weekday} className="pb-1 text-center text-2xs font-medium text-ink-faint">
            {weekday}
          </span>
        ))}
        {days.map((day) => {
          const occurrences = byDay.get(day) ?? []
          const { lines, visible } = linesOf.get(day) ?? { lines: [], visible: CHIPS }
          const inMonth = day.startsWith(month)
          const shown = lines.slice(0, visible)
          const more = lines.slice(visible).filter(Boolean).length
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
                inMonth ? 'bg-surface' : 'bg-surface-2/40 text-ink-faint',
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
              {/* Wide enough: titled chips and bands. */}
              <span className="hidden min-w-0 flex-col gap-0.5 @md:flex">
                {shown.map((line, index) => (
                  <Line key={line && line.kind !== 'under' ? `${line.occurrence.event.id}:${line.occurrence.date}` : index} line={line} />
                ))}
                {more > 0 && <span className="px-1 text-2xs leading-4 text-ink-soft">+{more} more</span>}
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
