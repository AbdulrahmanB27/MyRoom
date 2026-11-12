import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { IconButton, LoadingState, Select } from '@/design/components'
import { CalendarGrid } from '../components/CalendarGrid'
import { useHabitsRevision, useHabitsService } from '../hooks/useHabitsService'
import { habitsSettingsDefaults, type HabitsSettings } from '../settings'

/** The month at a glance, with an optional single-habit focus. */
export function HabitsCalendarView() {
  const service = useHabitsService()
  const navigate = useNavigate()
  const base = useModuleBasePath('habits')

  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const [habitId, setHabitId] = useState('')

  // Read again, in place, when a habit is ticked elsewhere (Today beside it, another window).
  const revision = useHabitsRevision()
  const habits = useAsyncValue(() => service.listHabits(), [service, revision], { keepPrevious: true }) ?? []
  const prefs = useModuleSettings<HabitsSettings>('habits', habitsSettingsDefaults)
  // The month in view stays up while the next one loads: switching never blinks the grid out.
  const cells = useAsyncValue(
    () => service.getMonthData(year, month, habitId || undefined),
    [service, year, month, habitId, revision],
    { keepPrevious: true },
  )

  function shiftMonth(delta: number) {
    const next = new Date(year, month + delta, 1)
    setYear(next.getFullYear())
    setMonth(next.getMonth())
  }

  const label = new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <IconButton label="Previous month" onClick={() => shiftMonth(-1)}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <span className="min-w-32 text-center text-sm font-semibold sm:min-w-40">{label}</span>
          <IconButton label="Next month" onClick={() => shiftMonth(1)}>
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
        {habits.length > 0 && (
          <Select value={habitId} onChange={(event) => setHabitId(event.target.value)} aria-label="Focus on habit">
            <option value="">All habits</option>
            {habits.map((habit) => (
              <option key={habit.id} value={habit.id}>
                {habit.name}
              </option>
            ))}
          </Select>
        )}
      </div>
      {cells === undefined ? (
        <LoadingState />
      ) : (
        <CalendarGrid
          cells={cells}
          focused={Boolean(habitId)}
          weekStartsOn={prefs?.weekStartsOn ?? 'monday'}
          onSelectDay={(date) => navigate(`${base}/day/${date}`)}
        />
      )}
      <p className="text-xs text-ink-faint">
        The tint is how the day went, the bar how many habits got done, the corner mark a note. Pick a day to review it.
      </p>
    </div>
  )
}
