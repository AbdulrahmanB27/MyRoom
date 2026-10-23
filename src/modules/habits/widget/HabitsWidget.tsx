import { Check } from 'lucide-react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { createHabitsService } from '../services/habits.service'
import { DAY_COLOR_ACCENT, DAY_COLOR_LABEL } from '../schema'

/** Pills shown before the rest fold into "+N". */
const PILLS = 8

/** An undone pill's outline, drawn from the ink — which glass re-points — so it reads on any desktop picture. */
const OPEN_EDGE = 'color-mix(in oklab, var(--color-ink-soft) 40%, transparent)'

/**
 * Today at a glance: the count, the day's colour, and each habit as a pill —
 * tinted in its colour with a check when done, outlined when not — so what's
 * left is named, not just counted. Spans throughout: it sits inside the
 * widget's button.
 */
export function HabitsWidget() {
  const storage = useStorage()
  const overview = useWidgetValue(() => createHabitsService(storage).getWidgetOverview(), [storage])
  const shown = overview?.habits.slice(0, PILLS) ?? []
  const more = (overview?.habits.length ?? 0) - shown.length
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">
        {overview ? `${overview.doneCount}/${overview.totalCount}` : '–'}
      </span>
      <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-soft">
        done today
        {overview?.dayColor && (
          <>
            <span aria-hidden>·</span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full" style={{ backgroundColor: DAY_COLOR_ACCENT[overview.dayColor] }} />
              {DAY_COLOR_LABEL[overview.dayColor]}
            </span>
          </>
        )}
      </span>
      {shown.length > 0 && (
        <span className="mt-2.5 flex flex-wrap gap-1">
          {shown.map((habit) => (
            <span
              key={habit.id}
              className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium"
              style={
                habit.done
                  ? {
                      backgroundColor: `color-mix(in srgb, ${habit.color} 18%, transparent)`,
                      borderColor: `color-mix(in srgb, ${habit.color} 50%, transparent)`,
                      color: 'var(--color-ink)',
                    }
                  : { borderColor: OPEN_EDGE, color: 'var(--color-ink-soft)' }
              }
            >
              {habit.done ? (
                <Check aria-hidden className="size-3 shrink-0" />
              ) : (
                <span aria-hidden className="size-2 shrink-0 rounded-full border-[1.5px]" style={{ borderColor: habit.color }} />
              )}
              <span className="truncate">{habit.name}</span>
              <span className="sr-only">{habit.done ? ' (done)' : ' (not done)'}</span>
            </span>
          ))}
          {more > 0 && (
            <span className="inline-flex items-center rounded-full px-1.5 py-0.5 text-2xs text-ink-soft">+{more}</span>
          )}
        </span>
      )}
    </span>
  )
}
