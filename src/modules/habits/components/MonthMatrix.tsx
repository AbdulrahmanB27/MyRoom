import { useEffect, useRef, useState } from 'react'
import { cn } from '@/design/cn'
import type { MonthProgress } from '../services/habits.service'

/**
 * The classic tracker wall: one row per habit, one square per day.
 * Scrolls sideways when the month is wider than the panel (a phone): the
 * names stay put at the left, today's column is scrolled into view, and
 * the right edge fades while more days wait there. It is a picture —
 * "Per habit" says the same in words — so screen readers skip it.
 */
export function MonthMatrix({ progress, todayDay }: { progress: MonthProgress; todayDay?: number }) {
  const days = Array.from({ length: progress.daysInMonth }, (_, i) => i + 1)
  const scroller = useRef<HTMLDivElement>(null)
  const todayColumn = useRef<HTMLSpanElement>(null)
  const [more, setMore] = useState(false)

  useEffect(() => {
    const box = scroller.current
    if (!box) return
    const measure = () => setMore(box.scrollLeft + box.clientWidth < box.scrollWidth - 1)
    // Today in the middle of the view, if the month doesn't fit.
    const column = todayColumn.current
    if (column) box.scrollLeft = column.offsetLeft - box.clientWidth / 2
    measure()
    box.addEventListener('scroll', measure, { passive: true })
    const resize = new ResizeObserver(measure)
    resize.observe(box)
    return () => {
      box.removeEventListener('scroll', measure)
      resize.disconnect()
    }
  }, [progress, todayDay])

  return (
    <div
      ref={scroller}
      aria-hidden
      className={cn(
        'relative overflow-x-auto pb-1',
        more && '[mask-image:linear-gradient(to_right,black_85%,transparent)]',
      )}
    >
      <div
        className="grid min-w-fit items-center gap-x-1 gap-y-1.5"
        style={{ gridTemplateColumns: `minmax(7rem, 9rem) repeat(${progress.daysInMonth}, 1.05rem)` }}
      >
        <span className="sticky left-0 z-[1] self-stretch bg-surface" />
        {days.map((day) => (
          <span
            key={day}
            ref={day === todayDay ? todayColumn : undefined}
            className={cn(
              'text-center text-2xs tabular-nums',
              day === todayDay ? 'font-semibold text-ink' : 'text-ink-faint',
            )}
          >
            {day}
          </span>
        ))}
        {progress.habits.map((row) => (
          <MatrixRow key={row.habit.id} row={row} todayDay={todayDay} />
        ))}
      </div>
    </div>
  )
}

function MatrixRow({ row, todayDay }: { row: MonthProgress['habits'][number]; todayDay?: number }) {
  return (
    <>
      <span className="sticky left-0 z-[1] flex min-w-0 items-center gap-1.5 self-stretch bg-surface pr-2">
        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.habit.color }} />
        <span className="truncate text-xs">{row.habit.name}</span>
      </span>
      {row.doneByDay.map((done, i) => (
        <span
          key={i}
          className={cn('h-[1.05rem] w-[1.05rem] rounded-[4px]', i + 1 === todayDay && 'ring-1 ring-ink/30')}
          style={{ backgroundColor: done ? row.habit.color : 'var(--color-surface-2)' }}
        />
      ))}
    </>
  )
}
