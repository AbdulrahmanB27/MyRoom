import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { addDays, formatDayLabel, formatShortDate, parseDateKey, todayKey } from '@/core/utils/dates'
import { Button, IconButton, LoadingState, Panel, SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'
import { useScheduleRevision, useScheduleService } from '../hooks/useSchedule'
import { HourPaintColumn } from '../components/HourPaintColumn'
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
 * click a day to open it in the Day view for editing. All seven days fit
 * a phone: the cells narrow and the headers drop to a letter and a date.
 */
export function ScheduleWeekView() {
  const service = useScheduleService()
  const navigate = useNavigate()
  const base = useModuleBasePath('schedule')
  const today = todayKey()
  const [start, setStart] = useState(() => weekStart(today))
  // Read again, in place, when hours are painted elsewhere (Day beside it, another window).
  const revision = useScheduleRevision()
  const days = useAsyncValue(() => service.getWeek(start), [service, start, revision], { keepPrevious: true })
  const categories = useAsyncValue(() => service.listCategories(true), [service, revision], { keepPrevious: true })

  if (!days || !categories) return <LoadingState />

  const loggedHours = days.reduce((sum, day) => sum + day.slots.filter((slot) => slot !== null).length, 0)

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Week of ${formatShortDate(start)}`}
        description={`${loggedHours}h logged across the week`}
        actions={
          <div className="flex items-center gap-1">
            <IconButton label="Previous week" onClick={() => setStart(addDays(start, -7))}>
              <ChevronLeft className="size-4" />
            </IconButton>
            {start !== weekStart(today) && (
              <Button size="sm" variant="ghost" onClick={() => setStart(weekStart(today))}>
                This week
              </Button>
            )}
            <IconButton
              label="Next week"
              tipAlign="end"
              onClick={() => setStart(addDays(start, 7))}
              disabled={start >= weekStart(today)}
            >
              <ChevronRight className="size-4" />
            </IconButton>
          </div>
        }
      />

      <Panel className="max-sm:p-3">
        <div className="flex gap-1 sm:gap-1.5">
          {/* Under the day headers (h-10 and mb-1): the hour labels, every three hours. */}
          <div aria-hidden className="shrink-0 pt-11">
            {Array.from({ length: HOURS_PER_DAY }, (_, hour) => (
              <div key={hour} className="flex h-4 items-center justify-end md:h-5">
                <span className="text-2xs leading-none text-ink-faint tabular-nums">
                  {hour % 3 === 0 ? formatHour(hour) : ''}
                </span>
              </div>
            ))}
          </div>
          {days.map((day, index) => {
            const isToday = day.date === today
            const isFuture = day.date > today
            const logged = day.slots.filter((slot) => slot !== null).length
            return (
              <div key={day.date} className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => navigate(isToday ? base : `${base}/day/${day.date}`)}
                  disabled={isFuture}
                  aria-label={`${formatDayLabel(day.date)}${isFuture ? '' : ` — ${logged}h logged`}`}
                  className={cn(
                    'mb-1 flex h-10 w-full flex-col items-center justify-center rounded-control text-xs leading-4 font-medium transition-colors',
                    isToday ? 'bg-surface-2 text-ink' : isFuture ? 'text-ink-faint' : 'text-ink-soft',
                    !isFuture && 'hover:bg-surface-2 hover:text-ink',
                  )}
                >
                  <span className="sm:hidden">{DAY_LABELS[index][0]}</span>
                  <span className="max-sm:hidden">{DAY_LABELS[index]}</span>
                  <span className="text-2xs font-normal text-ink-faint tabular-nums">
                    <span className="sm:hidden">{Number(day.date.slice(8))}</span>
                    <span className="max-sm:hidden">{formatShortDate(day.date)}</span>
                  </span>
                </button>
                <HourPaintColumn slots={day.slots} categories={categories} brush={null} size="week" future={isFuture} />
              </div>
            )
          })}
        </div>
      </Panel>
    </div>
  )
}
