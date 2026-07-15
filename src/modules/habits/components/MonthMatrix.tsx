import type { MonthProgress } from '../services/habits.service'

/**
 * The classic tracker wall: one row per habit, one square per day.
 * Scrolls horizontally when the month is wider than the panel.
 */
export function MonthMatrix({ progress, todayDay }: { progress: MonthProgress; todayDay?: number }) {
  const days = Array.from({ length: progress.daysInMonth }, (_, i) => i + 1)
  return (
    <div className="overflow-x-auto pb-1">
      <div
        className="grid min-w-fit items-center gap-x-1 gap-y-1.5"
        style={{ gridTemplateColumns: `minmax(7rem, 9rem) repeat(${progress.daysInMonth}, 1.05rem)` }}
      >
        <span aria-hidden />
        {days.map((day) => (
          <span
            key={day}
            className={`text-center text-[9px] tabular-nums ${day === todayDay ? 'font-bold text-ink' : 'text-ink-soft/70'}`}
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
      <span className="flex min-w-0 items-center gap-1.5 pr-2">
        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.habit.color }} />
        <span className="truncate text-xs">{row.habit.name}</span>
      </span>
      {row.doneByDay.map((done, i) => (
        <span
          key={i}
          title={`${row.habit.name} — day ${i + 1}${done ? ' ✓' : ''}`}
          className={`h-[1.05rem] w-[1.05rem] rounded-[4px] ${i + 1 === todayDay ? 'ring-1 ring-ink/30' : ''}`}
          style={{ backgroundColor: done ? row.habit.color : 'var(--color-surface-2)' }}
        />
      ))}
    </>
  )
}
