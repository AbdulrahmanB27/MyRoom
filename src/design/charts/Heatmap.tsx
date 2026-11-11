import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { addDays, parseDateKey, todayKey } from '@/core/utils/dates'
import { cn } from '../cn'
import { formatNumber, useMarkFocus } from './shared'

export interface HeatmapProps {
  /** A value per day, by 'YYYY-MM-DD'; a day left out is 0. */
  values: Record<string, number>
  /** What it shows, as its accessible name: 'Habits done per day'. */
  label: string
  /** The ramp's hue: the module's accent. */
  accent: string
  /** The last day shown (default today); the grid runs back from its week. */
  end?: string
  /** Weeks to show at most (default 26); fewer when the width is short — the latest are kept. */
  weeks?: number
  /** 1 starts the weeks on Monday (default), 0 on Sunday. */
  weekStartsOn?: 0 | 1
  /** A cell's tip and spoken name: (value, day) => 'Tue, Nov 10: 3 done'. */
  format?: (value: number, date: string) => string
  /** The value that fills a cell fully; default the largest shown. */
  max?: number
  className?: string
}

const CELL = 12
const GAP = 2
/** Between the weekday labels and the grid (gap-1.5). */
const LABEL_GAP = 6
const LEVELS = [0, 1, 2, 3, 4] as const
/** How much of the accent each level mixes into the surface: one hue, light to dark (dark to bright by night). */
const MIX = [0, 30, 52, 76, 100]

const dayTitle = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const monthShort = new Intl.DateTimeFormat(undefined, { month: 'short' })
const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short' })

function levelColor(level: number, accent: string): string {
  return level === 0 ? 'var(--color-surface-2)' : `color-mix(in oklab, ${accent} ${MIX[level]}%, var(--color-surface))`
}

/**
 * Days as a grid of cells, a column a week — a contribution graph: how
 * much each day held, in five steps of one hue from the empty well to the
 * full accent (by night the ramp runs from dark to bright, its own steps
 * against the dark surface). Months label the columns where they begin,
 * Mon / Wed / Fri the rows, and a Less–More key sits under it. It shows as
 * many weeks as fit (up to `weeks`), the latest kept, so a phone never
 * scrolls sideways. Every cell's tip shows on hover and on focus — one Tab
 * stop, ↑/↓ a day, ←/→ a week — and is its spoken name.
 */
export function Heatmap({
  values,
  label,
  accent,
  end = todayKey(),
  weeks: wanted = 26,
  weekStartsOn = 1,
  format = (value, date) => `${dayTitle.format(parseDateKey(date))}: ${formatNumber(value)}`,
  max: fixedMax,
  className,
}: HeatmapProps) {
  const wrapRef = useRef<HTMLElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(wanted)
  const keyId = useId()

  // As many whole weeks as the width holds, beside the weekday labels. The room is the parent's,
  // never the figure's own: the figure is as wide as the weeks it shows, so measuring it could
  // only ever keep (or lose) weeks, never win them back once a first layout had squeezed it.
  useLayoutEffect(() => {
    const wrap = wrapRef.current
    const host = wrap?.parentElement
    if (!wrap || !host) return
    const measure = () => {
      const style = getComputedStyle(host)
      const width = host.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const room = width - (labelsRef.current?.offsetWidth ?? 24) - LABEL_GAP
      setFit(Math.max(4, Math.min(wanted, Math.floor((room + GAP) / (CELL + GAP)))))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    observer.observe(wrap) // the labels' width settles when the font arrives
    return () => observer.disconnect()
  }, [wanted])

  const weeks = fit
  const lastWeekStart = addDays(end, -((parseDateKey(end).getDay() - weekStartsOn + 7) % 7))
  const start = addDays(lastWeekStart, -(weeks - 1) * 7)
  const days = useMemo(() => Array.from({ length: weeks * 7 }, (_, index) => addDays(start, index)), [start, weeks])
  const shown = days.filter((date) => date <= end)
  const max = fixedMax ?? Math.max(0, ...shown.map((date) => values[date] ?? 0))
  const level = (value: number) => (value <= 0 || max <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((value / max) * 4))))

  const focus = useMarkFocus(shown.length, shown.length - 1, (key, from) => {
    switch (key) {
      case 'ArrowUp':
        return from - 1
      case 'ArrowDown':
        return from + 1
      case 'ArrowLeft':
        return from - 7
      case 'ArrowRight':
        return from + 7
      case 'Home':
        return 0
      case 'End':
        return shown.length - 1
      default:
        return undefined
    }
  })

  // A month's name over the column its first day falls in (the first column names the month it
  // shows, unless a new one starts right after it); none in the last column, where it would run off.
  const months: { column: number; text: string }[] = []
  for (let column = 0; column < weeks - 1; column++) {
    const week = days.slice(column * 7, column * 7 + 7)
    const first = week.find((date) => date.endsWith('-01')) ?? (column === 0 ? week[0] : undefined)
    if (!first) continue
    const previous = months[months.length - 1]
    if (previous && column - previous.column < 3) {
      if (previous.column !== 0 || days[0].endsWith('-01')) continue
      months.pop()
    }
    months.push({ column, text: monthShort.format(parseDateKey(first)) })
  }
  const weekdays = days.slice(0, 7)
  const today = todayKey()

  return (
    <figure ref={wrapRef} className={cn('min-w-0', className)}>
      {/* As wide as the grid, so the key ends under its last week. */}
      <div className="w-fit max-w-full">
        <div className="flex gap-1.5">
          <div
            ref={labelsRef}
            aria-hidden
            className="grid shrink-0 pt-4"
            style={{ gridTemplateRows: `repeat(7, ${CELL}px)`, rowGap: GAP }}
          >
            {weekdays.map((date, index) => (
              <span key={date} className="text-2xs leading-3 text-ink-faint">
                {index % 2 === 0 ? weekdayShort.format(parseDateKey(date)) : ''}
              </span>
            ))}
          </div>
          <div className="min-w-0">
            <div aria-hidden className="relative h-4">
              {months.map(({ column, text }) => (
                <span
                  key={column}
                  className="absolute top-0 text-2xs leading-3 text-ink-faint"
                  style={{ left: column * (CELL + GAP) }}
                >
                  {text}
                </span>
              ))}
            </div>
            <div
              {...focus.container}
              role="list"
              aria-label={label}
              aria-describedby={keyId}
              className="grid grid-flow-col"
              style={{ gridTemplateRows: `repeat(7, ${CELL}px)`, gridAutoColumns: CELL, gap: GAP }}
            >
              {days.map((date, index) => {
                if (date > end) return <span key={date} aria-hidden />
                const value = values[date] ?? 0
                const text = format(value, date)
                const column = Math.floor(index / 7)
                return (
                  <span
                    key={date}
                    {...focus.item(index)}
                    role="listitem"
                    aria-label={text}
                    data-tip={text}
                    data-tip-align={column < 3 ? 'start' : column > weeks - 4 ? 'end' : undefined}
                    className={cn(
                      'block rounded-[3px] outline-offset-1',
                      date === today && 'ring-1 ring-ink-soft ring-inset',
                    )}
                    style={{ backgroundColor: levelColor(level(value), accent) }}
                  />
                )
              })}
            </div>
          </div>
        </div>
        <figcaption id={keyId} className="mt-2 flex items-center justify-end gap-1 text-2xs text-ink-faint">
          <span>Less</span>
          {LEVELS.map((step) => (
            <span
              key={step}
              aria-hidden
              className="size-3 rounded-[3px]"
              style={{ backgroundColor: levelColor(step, accent) }}
            />
          ))}
          <span>More</span>
          <span className="sr-only">: darker is more, up to {formatNumber(max)} on a day.</span>
        </figcaption>
      </div>
    </figure>
  )
}
