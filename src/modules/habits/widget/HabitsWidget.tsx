import { Check } from 'lucide-react'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { useWidgetWrite } from '@/core/hooks/widgetActions'
import { celebrate } from '@/core/settings/celebrations'
import { todayKey } from '@/core/utils/dates'
import { cn } from '@/design/cn'
import { useHabitsService } from '../hooks/useHabitsService'
import { DAY_COLOR_ACCENT, DAY_COLOR_LABEL } from '../schema'
import { toggleWidgetHabit } from './actions'

/** Pills shown before the rest fold into "+N". */
const PILLS = 8

/** An undone pill's outline, drawn from the ink — which glass re-points — so it reads on any desktop picture. */
const OPEN_EDGE = 'color-mix(in oklab, var(--color-ink-soft) 40%, transparent)'

/**
 * Today at a glance: the count, the day's colour, and each habit as a pill —
 * tinted in its colour with a check when done, outlined when not — so what's
 * left is named. The pills become buttons only on an interactive surface.
 */
export function HabitsWidget() {
  const service = useHabitsService()
  const actions = useWidgetWrite()
  const overview = useWidgetValue(
    async () => ({ date: todayKey(), ...(await service.getWidgetOverview()) }),
    [service, actions.revision],
  )
  const shown = overview?.habits.slice(0, PILLS) ?? []
  const more = (overview?.habits.length ?? 0) - shown.length
  const Pill = actions.enabled ? 'button' : 'span'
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
            <Pill
              key={habit.id}
              type={actions.enabled ? 'button' : undefined}
              aria-label={actions.enabled ? habit.name : undefined}
              aria-pressed={actions.enabled ? habit.done : undefined}
              aria-disabled={actions.enabled ? actions.busy : undefined}
              onClick={actions.enabled && overview ? (event) => {
                const pill = event.currentTarget
                void actions.run(async () => {
                  const done = await toggleWidgetHabit(service, overview.date, habit)
                  if (done && pill.isConnected) celebrate(pill)
                })
              } : undefined}
              className={cn(
                'inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium',
                actions.enabled && 'cursor-pointer hover:ring-1 hover:ring-current focus-visible:outline-current aria-disabled:cursor-wait',
              )}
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
              {!actions.enabled && <span className="sr-only">{habit.done ? ' (done)' : ' (not done)'}</span>}
            </Pill>
          ))}
          {more > 0 && (
            <span className="inline-flex items-center rounded-full px-1.5 py-0.5 text-2xs text-ink-soft">+{more}</span>
          )}
        </span>
      )}
    </span>
  )
}
