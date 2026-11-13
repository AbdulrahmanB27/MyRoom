import { CalendarDays, CalendarRange, Plus } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { StorageScope, useStorage } from '@/core/runtime/RuntimeProvider'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { announcingStorage } from '@/core/storage/changeFeed'
import { addDays, todayKey } from '@/core/utils/dates'
import { StatTile } from '@/design/charts'
import { Button, IconButton, LoadingState, Panel } from '@/design/components'
import { cn } from '@/design/cn'
import { CountdownRow } from '../components/CountdownRow'
import { DayEvents } from '../components/DayEvents'
import { DeleteEvent } from '../components/DeleteEvent'
import { EventCapture } from '../components/EventCapture'
import { EventRow } from '../components/EventRow'
import { MonthBar } from '../components/MonthBar'
import { MonthGrid } from '../components/MonthGrid'
import { MonthAhead } from '../insight/CalendarInsight'
import { useCalendarInsight, useCalendarService, useDataRevision } from '../hooks/useCalendar'
import { calendarSettingsDefaults, type CalendarSettings } from '../settings'
import { dayHeading, eventCount as events, formatShortDay } from '../utils/format'
import { agendaDays, monthGridDays, monthOf, occurrencesByDay, type Occurrence } from '../utils/occurrences'
import { featuredWhy } from '../utils/countdown'
import { progressOf } from '../utils/progress'
import type { CalendarOutletContext } from './CalendarLayout'

const accent = 'var(--color-calendar)'

/** How far "Coming up" looks, from tomorrow. */
const COMING_DAYS = 14

/**
 * The Calendar full screen (manifest `fullView`): its own dashboard, every
 * part live. The month is the room's centre — a large grid filling the
 * height, long events as bands and stripes, as many lines a day as fit —
 * with the capture bar over it. Beside it, the day picked on it (today
 * at first) and what is coming up in the two weeks after; then the week's
 * and the month ahead's numbers with the bars of what starts each day,
 * what is under way with its bar, and the countdowns. Each column scrolls
 * on its own. Narrower, the two side columns fold into one.
 *
 * Its writes are announced (core/storage/changeFeed), so the parts that
 * read the same events — the grid, the day, the numbers — follow each
 * other in place.
 */
export function CalendarFullView() {
  const storage = useStorage()
  const announcing = useMemo(() => announcingStorage(storage), [storage])
  return (
    <StorageScope storage={announcing}>
      <CalendarOverview />
    </StorageScope>
  )
}

/** A panel's title, as the dashboard's panels head theirs: small and semibold, a count or an action at its end. */
function PanelTitle({ title, meta, action }: { title: string; meta?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex min-h-8 items-center gap-2">
      <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{title}</h2>
      {meta && <span className="shrink-0 text-xs text-ink-faint tabular-nums">{meta}</span>}
      {action}
    </div>
  )
}

function CalendarOverview() {
  const base = useModuleBasePath('calendar')
  const navigate = useNavigate()
  const service = useCalendarService()
  const revision = useDataRevision()
  const prefs = useModuleSettings<CalendarSettings>('calendar', calendarSettingsDefaults)
  const weekStartsOn = prefs?.weekStartsOn ?? calendarSettingsDefaults.weekStartsOn
  // Under the module's own frame (its capture bar and tabs) when a shell mounts it there: one capture bar, not two.
  const frame = useOutletContext<Partial<CalendarOutletContext> | undefined>()
  const framed = typeof frame?.addedAt === 'number'
  const addedAt = frame?.addedAt

  const today = todayKey()
  const [selected, setSelected] = useState(today)
  const [month, setMonth] = useState(() => monthOf(today))
  const days = useMemo(() => monthGridDays(month, weekStartsOn), [month, weekStartsOn])
  const from = days[0]
  const to = days[days.length - 1]
  const tomorrow = addDays(today, 1)
  const until = addDays(today, COMING_DAYS)

  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const deps = [service, revision, addedAt, version]
  const shown = useAsyncValue(() => service.occurrences(from, to), [...deps, from, to], { keepPrevious: true })
  const byDay = useMemo(() => occurrencesByDay(shown ?? [], from, to), [shown, from, to])
  const picked = useAsyncValue(() => service.occurrences(selected, selected), [...deps, selected], {
    keepPrevious: true,
  })
  const coming = useAsyncValue(() => service.occurrences(tomorrow, until), [...deps, tomorrow, until], {
    keepPrevious: true,
  })
  const countdowns = useAsyncValue(() => service.getCountdowns(today), [...deps, today, weekStartsOn], {
    keepPrevious: true,
  })
  const insight = useCalendarInsight(`${addedAt}:${version}`)

  // What starts after today, by day — the day open beside it left out, as it is listed above.
  const comingDays = useMemo(
    () =>
      agendaDays(
        (coming ?? []).filter((occurrence) => occurrence.date >= tomorrow),
        tomorrow,
      ).filter((day) => day.date !== selected),
    [coming, tomorrow, selected],
  )
  // Today, what is under way stands in its own panel with its bar: the day lists what is its own.
  const dayEvents = useMemo(() => {
    if (picked === undefined) return undefined
    const listed = occurrencesByDay(picked, selected, selected).get(selected) ?? []
    const now = new Date()
    return selected === today ? listed.filter((occurrence) => !progressOf(occurrence, now)) : listed
  }, [picked, selected, today])

  // A moment of nothing rather than a Monday grid that reshuffles into a Sunday one.
  if (prefs === undefined) return null

  const pick = (date: string) => {
    setSelected(date)
    setMonth(monthOf(date))
  }
  const deleteAction = (occurrence: Occurrence) => (
    <DeleteEvent event={occurrence.event} date={occurrence.date} look="row" onDeleted={refresh} onUndone={refresh} />
  )
  const newCountdown = () => navigate(`${base}/new`, { state: { back: base, countdown: true } })

  const monthArea = (
    <div className="flex min-h-0 flex-col gap-5">
      {!framed && <EventCapture day={selected} onAdded={(event) => pick(event.date)} />}
      <Panel className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        <MonthBar
          month={month}
          onMonth={setMonth}
          onToday={() => pick(today)}
          showingToday={selected === today && month === monthOf(today)}
        />
        <div className="min-h-0 flex-1">
          <MonthGrid
            month={month}
            days={days}
            byDay={byDay}
            today={today}
            selected={selected}
            weekStartsOn={weekStartsOn}
            onSelect={setSelected}
            fill
          />
        </div>
      </Panel>
    </div>
  )

  const day = (
    <Panel aria-label="The day, and what is coming up" className="@[80rem]:min-h-0 @[80rem]:overflow-y-auto">
      <DayEvents
        date={selected}
        today={today}
        occurrences={dayEvents}
        base={base}
        back={base}
        onChanged={refresh}
      />
      <section aria-label="Coming up" className="mt-5 border-t border-line pt-4">
        <PanelTitle title="Coming up" meta="next two weeks" />
        {coming === undefined ? (
          <LoadingState />
        ) : comingDays.length === 0 ? (
          <p className="text-sm text-ink-soft">Nothing else in the next two weeks.</p>
        ) : (
          <div className="space-y-3">
            {comingDays.map((agenda) => (
              <div key={agenda.date}>
                <button
                  type="button"
                  onClick={() => pick(agenda.date)}
                  className="rounded-control text-xs font-medium text-ink-soft transition-colors duration-150 hover:text-ink"
                >
                  {dayHeading(agenda.date, today)}
                </button>
                <div className="-mx-2 mt-0.5">
                  {agenda.occurrences.map((occurrence) => (
                    <EventRow
                      key={`${occurrence.event.id}:${occurrence.date}`}
                      occurrence={occurrence}
                      today={today}
                      base={base}
                      back={base}
                      actions={deleteAction(occurrence)}
                      plain
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </Panel>
  )

  const ahead =
    insight === undefined ? (
      <Panel>
        <LoadingState className="py-6" />
      </Panel>
    ) : !insight.hasEvents ? (
      <Panel className="space-y-3">
        <PanelTitle title="Nothing on the calendar yet" />
        <p className="-mt-2 text-sm text-ink-soft">
          A trip, a birthday, a deadline: type it in over the month, and the days left to it show here.
        </p>
        <Button size="sm" onClick={() => navigate(`${base}/new`, { state: { back: base } })}>
          <Plus className="size-4" /> New event
        </Button>
      </Panel>
    ) : (
      <>
        <Panel className="space-y-5" aria-label="The week and the month ahead">
          <div className="grid grid-cols-2 gap-4">
            <StatTile
              label="This week"
              value={events(insight.week.count)}
              hint={`${formatShortDay(insight.week.from, today)} – ${formatShortDay(insight.week.to, today)}`}
              icon={CalendarDays}
              accent={accent}
            />
            <StatTile
              label="Next 31 days"
              value={events(insight.ahead.reduce((sum, day) => sum + day.count, 0))}
              hint={`to ${formatShortDay(insight.ahead[insight.ahead.length - 1].date, today)}`}
              icon={CalendarRange}
              accent={accent}
            />
          </div>
          <MonthAhead ahead={insight.ahead} today={today} height={64} />
        </Panel>
        {insight.underWay.length > 0 && (
          <Panel aria-label="Under way">
            <PanelTitle title="Under way" meta={insight.underWay.length} />
            <div className="-mx-2 space-y-1">
              {insight.underWay.map(({ occurrence, progress }) => (
                <EventRow
                  key={`${occurrence.event.id}:${occurrence.date}`}
                  occurrence={occurrence}
                  today={today}
                  base={base}
                  back={base}
                  progress={progress}
                  plain
                />
              ))}
            </div>
          </Panel>
        )}
      </>
    )

  const counting = (
    <Panel aria-label="Countdowns">
      <PanelTitle
        title="Countdowns"
        meta={countdowns && countdowns.countdowns.length > 0 ? countdowns.countdowns.length : undefined}
        action={
          <IconButton size="sm" label="New countdown" tipAlign="end" onClick={newCountdown} className="-mr-2">
            <Plus className="size-4" />
          </IconButton>
        }
      />
      {countdowns === undefined ? (
        <LoadingState className="py-6" />
      ) : countdowns.countdowns.length === 0 ? (
        <p className="text-sm text-ink-soft">
          Turn on “Count down to this” on any event — a trip, a birthday — and the days left to it show here.
        </p>
      ) : (
        <ul className="-mx-2 space-y-0.5">
          {countdowns.countdowns.map((countdown) => (
            <CountdownRow
              key={countdown.event.id}
              countdown={countdown}
              today={today}
              weekStartsOn={weekStartsOn}
              base={base}
              back={base}
              featured={
                countdown.event.id === countdowns.featuredId
                  ? featuredWhy(countdowns.pinnedId, countdowns.featuredId)
                  : undefined
              }
              pinned={countdowns.pinnedId === countdown.event.id}
              onChanged={refresh}
              plain
            />
          ))}
        </ul>
      )}
    </Panel>
  )

  return (
    <div className="@container h-full">
      <div
        className={cn(
          'grid h-full grid-rows-[minmax(0,1fr)] gap-5',
          'grid-cols-[minmax(0,1fr)_21rem] @[80rem]:grid-cols-[minmax(0,1fr)_19rem_21rem]',
          '@[112rem]:grid-cols-[minmax(0,1fr)_23rem_24rem]',
        )}
      >
        {monthArea}
        {/* Narrower, the day and the rest share one scrolling column; wide, each is a column of its own. */}
        <div className="-m-1 flex min-h-0 flex-col gap-5 overflow-y-auto p-1 @[80rem]:contents">
          {day}
          <div className="flex flex-col gap-5 @[80rem]:-m-1 @[80rem]:min-h-0 @[80rem]:overflow-y-auto @[80rem]:p-1">
            {ahead}
            {counting}
          </div>
        </div>
      </div>
    </div>
  )
}
