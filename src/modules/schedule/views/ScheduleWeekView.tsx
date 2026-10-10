import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { addDays, formatShortDate, parseDateKey, todayKey } from '@/core/utils/dates'
import { Button, Panel, SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'
import { useScheduleService } from '../hooks/useSchedule'
import { HOURS_PER_DAY } from '../schema'
import { formatHour } from '../utils/time'

/** Monday of the week containing the given date. */
function weekStart(date: string): string {
  const day = parseDateKey(date).getDay()
  return addDays(date, -((day + 6) % 7))
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/**
 * The week at a glance: 7 × 24 painted cells. Read-only on purpose —
 * click a day to open it in the Day view for editing.
 */
export function ScheduleWeekView() {
  const service = useScheduleService()
  const navigate = useNavigate()
  const base = useModuleBasePath('schedule')
  const today = todayKey()
  const [start, setStart] = useState(() => weekStart(today))
  const days = useAsyncValue(() => service.getWeek(start), [service, start])
  const categories = useAsyncValue(() => service.listCategories(true), [service])

  if (!days || !categories) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }

  const colorById = new Map(categories.map((category) => [category.id, category.color]))
  const nameById = new Map(categories.map((category) => [category.id, category.name]))
  const loggedHours = days.reduce((sum, day) => sum + day.slots.filter((slot) => slot !== null).length, 0)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeader
          title={`Week of ${formatShortDate(start)}`}
          description={`${loggedHours}h logged across the week`}
        />
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => setStart(addDays(start, -7))} aria-label="Previous week" data-tip="Previous week">
            <ChevronLeft className="size-4" />
          </Button>
          {start !== weekStart(today) && (
            <Button size="sm" variant="ghost" onClick={() => setStart(weekStart(today))}>
              This week
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setStart(addDays(start, 7))}
            disabled={start >= weekStart(today)}
            aria-label="Next week"
            data-tip="Next week"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <Panel className="overflow-x-auto p-4">
        <div className="flex min-w-[560px] gap-1.5">
          <div aria-hidden className="mr-1 shrink-0 pt-7 text-right">
            {Array.from({ length: HOURS_PER_DAY }, (_, hour) => (
              <div key={hour} className="flex h-4 items-center justify-end md:h-5">
                <span className="text-[10px] leading-none text-ink-soft/70 tabular-nums">
                  {hour % 3 === 0 ? formatHour(hour) : ''}
                </span>
              </div>
            ))}
          </div>
          {days.map((day, index) => {
            const isToday = day.date === today
            const isFuture = day.date > today
            return (
              <div key={day.date} className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => navigate(isToday ? base : `${base}/day/${day.date}`)}
                  disabled={isFuture}
                  className={cn(
                    'mb-1 block w-full rounded-control py-1 text-center text-xs font-medium transition-colors',
                    isToday ? 'bg-surface-2 text-ink' : 'text-ink-soft',
                    isFuture ? 'opacity-45' : 'hover:bg-surface-2 hover:text-ink',
                  )}
                >
                  {DAY_LABELS[index]}
                  <span className="block text-[10px] font-normal text-ink-soft/70">{formatShortDate(day.date)}</span>
                </button>
                {day.slots.map((slot, hour) => {
                  const color = slot === null ? null : (colorById.get(slot) ?? null)
                  return (
                    <div
                      key={hour}
                      className="h-4 p-px md:h-5"
                      title={slot ? `${DAY_LABELS[index]} ${formatHour(hour)} — ${nameById.get(slot) ?? ''}` : undefined}
                    >
                      <div
                        className={cn('h-full w-full rounded-[4px]', color === null && !isFuture && 'border border-dashed border-line/70')}
                        style={color === null ? undefined : { backgroundColor: color, opacity: 0.9 }}
                      />
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </Panel>
    </div>
  )
}
