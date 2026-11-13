import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { isDateKey, todayKey } from '@/core/utils/dates'
import { Panel } from '@/design/components'
import { DayEvents } from '../components/DayEvents'
import { MonthBar } from '../components/MonthBar'
import { MonthGrid } from '../components/MonthGrid'
import { useCalendarService, useDataRevision } from '../hooks/useCalendar'
import { calendarSettingsDefaults, type CalendarSettings } from '../settings'
import { isMonthKey, monthGridDays, monthOf, occurrencesByDay } from '../utils/occurrences'
import { useCalendarOutletContext } from './CalendarLayout'

/**
 * The month on the wall. Home shows this month with today open; `day/:date`
 * opens a day (its events listed beside the grid on a wide page, under it
 * on a narrow one, where one is added);
 * `month/:month` shows a month with no day open. Moving around replaces
 * the address rather than piling up history.
 */
export function CalendarMonthView() {
  const { month: monthParam, date: dateParam } = useParams()
  const base = useModuleBasePath('calendar')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const service = useCalendarService()
  const { addedAt } = useCalendarOutletContext()
  const prefs = useModuleSettings<CalendarSettings>('calendar', calendarSettingsDefaults)
  const weekStartsOn = prefs?.weekStartsOn ?? calendarSettingsDefaults.weekStartsOn

  const today = todayKey()
  const selected = isDateKey(dateParam) ? dateParam : monthParam === undefined ? today : undefined
  const month = selected ? monthOf(selected) : isMonthKey(monthParam) ? monthParam : monthOf(today)
  const days = useMemo(() => monthGridDays(month, weekStartsOn), [month, weekStartsOn])
  const from = days[0]
  const to = days[days.length - 1]

  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const revision = useDataRevision()
  const occurrences = useAsyncValue(
    () => service.occurrences(from, to),
    [service, from, to, addedAt, version, revision],
    { keepPrevious: true },
  )
  const byDay = useMemo(() => occurrencesByDay(occurrences ?? [], from, to), [occurrences, from, to])

  const go = (path: string) => navigate(`${base}/${path}`, { replace: true })

  // A moment of nothing rather than a Monday grid that reshuffles into a Sunday one.
  if (prefs === undefined) return null

  return (
    // Wide enough (a desktop page), the open day sits beside the month and stays in view
    // as the page scrolls; narrower (a phone, a room overlay), it follows under the grid.
    <div className="@container">
      <div className="space-y-4 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_16rem] @3xl:items-start @3xl:gap-5 @3xl:space-y-0">
        <div className="space-y-4">
          <MonthBar
            month={month}
            onMonth={(next) => go(`month/${next}`)}
            onToday={() => go(`day/${today}`)}
            showingToday={selected === today}
          />

          <MonthGrid
            month={month}
            days={days}
            byDay={byDay}
            today={today}
            selected={selected}
            weekStartsOn={weekStartsOn}
            onSelect={(day) => go(`day/${day}`)}
          />
        </div>

        {selected ? (
          <Panel className="@3xl:sticky @3xl:top-0 @3xl:max-h-[calc(100dvh-4rem)] @3xl:overflow-y-auto @3xl:p-4">
            <DayEvents
              date={selected}
              today={today}
              occurrences={occurrences === undefined ? undefined : (byDay.get(selected) ?? [])}
              base={base}
              back={pathname}
              onChanged={refresh}
            />
          </Panel>
        ) : (
          <p className="text-center text-sm text-ink-soft @3xl:pt-12">Pick a day to see what's on it, or to add something.</p>
        )}
      </div>
    </div>
  )
}
