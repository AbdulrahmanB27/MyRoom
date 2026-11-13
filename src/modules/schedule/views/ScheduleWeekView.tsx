import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { addDays, formatShortDate, todayKey } from '@/core/utils/dates'
import { Button, IconButton, LoadingState, Panel, SectionHeader } from '@/design/components'
import { useScheduleRevision, useScheduleService } from '../hooks/useSchedule'
import { WeekGrid } from '../components/WeekGrid'
import { weekStart } from '../utils/time'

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
        <WeekGrid
          days={days}
          categories={categories}
          today={today}
          onPick={(date) => navigate(date === today ? base : `${base}/day/${date}`)}
        />
      </Panel>
    </div>
  )
}
