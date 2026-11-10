import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { daysBetween, isDateKey, parseDateKey, todayKey } from '@/core/utils/dates'
import { Button, IconButton, LoadingState, Panel } from '@/design/components'
import { DeleteEvent } from '../components/DeleteEvent'
import { EventRow } from '../components/EventRow'
import { MonthGrid } from '../components/MonthGrid'
import { useCalendarService, useDataRevision } from '../hooks/useCalendar'
import { calendarSettingsDefaults, type CalendarSettings } from '../settings'
import { dayHeading } from '../utils/format'
import { isMonthKey, monthGridDays, monthOf, occurrencesByDay, shiftMonth } from '../utils/occurrences'
import { progressOf } from '../utils/progress'
import { useCalendarOutletContext } from './CalendarLayout'

/** "Saturday, October 17" — with the year when it isn't this one. */
function longDate(date: string, today: string): string {
  return parseDateKey(date).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
}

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
  const now = new Date()
  const byDay = useMemo(() => occurrencesByDay(occurrences ?? [], from, to), [occurrences, from, to])
  const dayEvents = selected ? (byDay.get(selected) ?? []) : []

  const go = (path: string) => navigate(`${base}/${path}`, { replace: true })
  const label = parseDateKey(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const showingToday = selected === today

  // A moment of nothing rather than a Monday grid that reshuffles into a Sunday one.
  if (prefs === undefined) return null

  return (
    // Wide enough (a desktop page), the open day sits beside the month and stays in view
    // as the page scrolls; narrower (a phone, a room overlay), it follows under the grid.
    <div className="@container">
      <div className="space-y-4 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_16rem] @3xl:items-start @3xl:gap-5 @3xl:space-y-0">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              <IconButton label="Previous month" onClick={() => go(`month/${shiftMonth(month, -1)}`)}>
                <ChevronLeft className="size-4" />
              </IconButton>
              <span className="min-w-40 text-center text-sm font-semibold">{label}</span>
              <IconButton label="Next month" onClick={() => go(`month/${shiftMonth(month, 1)}`)}>
                <ChevronRight className="size-4" />
              </IconButton>
            </div>
            <Button size="sm" variant="ghost" disabled={showingToday} onClick={() => go(`day/${today}`)}>
              Today
            </Button>
          </div>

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
          <Panel className="space-y-3 @3xl:sticky @3xl:top-0 @3xl:max-h-[calc(100dvh-4rem)] @3xl:overflow-y-auto @3xl:p-4">
            <div className="flex items-start justify-between gap-2">
              <h2 className="min-w-0 pt-1 text-sm font-semibold text-ink">
                {/* Today, tomorrow and yesterday say so first, the date on a line of its own. */}
                {Math.abs(daysBetween(today, selected)) <= 1 ? (
                  <>
                    {dayHeading(selected, today)}
                    <span className="block text-xs font-normal text-ink-faint">{longDate(selected, today)}</span>
                  </>
                ) : (
                  longDate(selected, today)
                )}
              </h2>
              <IconButton
                size="sm"
                label="Add on this day, with every option"
                tipAlign="end"
                onClick={() => navigate(`${base}/new`, { state: { back: pathname, date: selected } })}
              >
                <CalendarPlus className="size-4" />
              </IconButton>
            </div>
            {occurrences === undefined ? (
              <LoadingState />
            ) : dayEvents.length === 0 ? (
              <p className="text-sm text-ink-soft">Nothing on this day — type it in above, or add one with every option.</p>
            ) : (
              <div className="-mx-2">
                {dayEvents.map((occurrence) => (
                  <EventRow
                    key={`${occurrence.event.id}:${occurrence.date}`}
                    occurrence={occurrence}
                    today={today}
                    base={base}
                    back={pathname}
                    progress={progressOf(occurrence, now)}
                    actions={
                      <DeleteEvent
                        event={occurrence.event}
                        date={occurrence.date}
                        look="row"
                        onDeleted={refresh}
                        onUndone={refresh}
                      />
                    }
                    plain
                  />
                ))}
              </div>
            )}
          </Panel>
        ) : (
          <p className="text-center text-sm text-ink-soft @3xl:pt-12">Pick a day to see what's on it, or to add something.</p>
        )}
      </div>
    </div>
  )
}
