import { Archive, Hourglass, Pin, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { todayKey } from '@/core/utils/dates'
import { Button, EmptyState, IconButton, LoadingState, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { showToast } from '@/design/toasts'
import { EventProgress } from '../components/EventProgress'
import { useCalendarService, useDataRevision, useWeekStart } from '../hooks/useCalendar'
import { countdownFigure, type Countdown } from '../utils/countdown'
import { formatEventDate, repeatLabel } from '../utils/format'
import { progressOf, type Progress } from '../utils/progress'
import { useCalendarOutletContext } from './CalendarLayout'

/** "Mon, Nov 2", or "Fri, Oct 9 – Mon, Oct 12" for a stay. */
function spanLabel(countdown: Countdown, today: string): string {
  const first = formatEventDate(countdown.date, today)
  return countdown.endDate === countdown.date ? first : `${first} – ${formatEventDate(countdown.endDate, today)}`
}

/** The big figure: days to go — or, for a long event under way, days left of it. */
function figureOf(countdown: Countdown, progress: Progress | undefined): { figure: string; caption: string } {
  if (countdown.ongoing && progress && progress.daysLeft > 0) {
    return { figure: String(progress.daysLeft), caption: progress.daysLeft === 1 ? 'day left' : 'days left' }
  }
  return countdownFigure(countdown)
}

/**
 * Every countdown, nearest first: days left in big figures, a repeating
 * one counting to its next time round. A long one under way counts the
 * days it has left, its bar under its title. One is on the Calendar card
 * — the nearest, or the one pinned here. A one-off that has passed says
 * so and offers to be archived.
 */
export function CalendarCountdownsView() {
  const base = useModuleBasePath('calendar')
  const navigate = useNavigate()
  const service = useCalendarService()
  const { addedAt } = useCalendarOutletContext()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)

  const today = todayKey()
  const revision = useDataRevision()
  const weekStartsOn = useWeekStart()
  const overview = useAsyncValue(
    () => service.getCountdowns(today),
    [service, today, addedAt, version, revision, weekStartsOn],
    { keepPrevious: true },
  )
  const back = `${base}/countdowns`
  const newCountdown = () => navigate(`${base}/new`, { state: { back, countdown: true } })

  if (overview === undefined) return <LoadingState />
  if (overview.countdowns.length === 0) {
    return (
      <EmptyState
        icon={Hourglass}
        accent="var(--color-calendar)"
        title="Nothing to count down to yet"
        description="A trip, a birthday, a deadline: turn on “Count down to this” on any event and the days left show here — and the nearest on the Calendar card."
        action={
          <Button size="sm" variant="primary" onClick={newCountdown}>
            <Plus className="size-4" /> New countdown
          </Button>
        }
      />
    )
  }

  const featured = overview.countdowns.find((countdown) => countdown.event.id === overview.featuredId)
  const now = new Date()
  // The row's tag says which one is on the card; its tip says why.
  const why =
    featured && overview.pinnedId === featured.event.id
      ? 'Pinned to the Calendar card'
      : 'On the Calendar card as the nearest — pin another to show it instead'

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {!featured && (
          <p className="mr-auto text-xs text-ink-faint">
            Every countdown here has passed — the Calendar card waits for the next one.
          </p>
        )}
        <Button size="sm" variant="ghost" onClick={newCountdown} className="-mr-3">
          <Plus className="size-4" /> New countdown
        </Button>
      </div>
      <ul className="space-y-2">
        {overview.countdowns.map((countdown) => {
          const { event } = countdown
          const occurrence = { event, date: countdown.date, endDate: countdown.endDate }
          const progress = countdown.passed ? undefined : progressOf(occurrence, now)
          const { figure, caption } = figureOf(countdown, progress)
          const pinned = overview.pinnedId === event.id
          const rule = repeatLabel(event, { weekStartsOn, today })
          return (
            <li
              key={event.id}
              className="flex items-center gap-1 rounded-panel border border-line bg-surface pr-2 transition-colors duration-150 hover:border-line-strong"
            >
              <Link
                to={`${base}/event/${event.id}`}
                state={{ back }}
                className="flex min-w-0 flex-1 items-center gap-4 rounded-l-panel py-3 pl-4"
              >
                {/* Passed: the figure goes quiet, the title stays legible. */}
                <span
                  className={cn('flex w-16 shrink-0 flex-col items-center', countdown.passed && 'text-ink-faint')}
                  style={{ color: countdown.passed ? undefined : event.color }}
                >
                  <span className="text-2xl leading-none font-semibold tabular-nums">{figure}</span>
                  {caption && <span className="mt-1 text-2xs text-ink-faint">{caption}</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-ink">{event.title}</span>
                    {event.id === overview.featuredId && (
                      <span data-tip={why} className="shrink-0">
                        <Tag accent="var(--color-calendar)">On the card</Tag>
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-ink-faint">
                    {countdown.passed ? `Was ${spanLabel(countdown, today)}` : spanLabel(countdown, today)}
                    {rule && ` · ${rule}`}
                  </span>
                  {progress && (
                    <EventProgress occurrence={occurrence} progress={progress} className="mt-1.5 max-w-80" />
                  )}
                </span>
              </Link>
              {countdown.passed ? (
                <IconButton
                  size="sm"
                  label="Archive — off the lists, never deleted"
                  tipAlign="end"
                  onClick={async () => {
                    await service.archiveEvent(event.id)
                    refresh()
                    showToast({
                      message: `Archived “${event.title}”`,
                      action: {
                        label: 'Undo',
                        run: async () => {
                          await service.restoreEvent(event.id)
                          refresh()
                        },
                      },
                    })
                  }}
                >
                  <Archive className="size-4" />
                </IconButton>
              ) : (
                <IconButton
                  size="sm"
                  label={pinned ? 'Unpin — the card goes back to the nearest' : 'Pin to the Calendar card'}
                  aria-pressed={pinned}
                  active={pinned}
                  accent="var(--color-calendar)"
                  tipAlign="end"
                  onClick={async () => {
                    await service.pinCountdown(pinned ? null : event.id)
                    refresh()
                  }}
                >
                  <Pin className="size-4" />
                </IconButton>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
