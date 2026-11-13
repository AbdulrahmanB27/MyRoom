import { Hourglass, Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { todayKey } from '@/core/utils/dates'
import { Button, EmptyState, LoadingState } from '@/design/components'
import { CountdownRow } from '../components/CountdownRow'
import { useCalendarService, useDataRevision, useWeekStart } from '../hooks/useCalendar'
import { featuredWhy } from '../utils/countdown'
import { useCalendarOutletContext } from './CalendarLayout'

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

  const featured = overview.countdowns.some((countdown) => countdown.event.id === overview.featuredId)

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
        {overview.countdowns.map((countdown) => (
          <CountdownRow
            key={countdown.event.id}
            countdown={countdown}
            today={today}
            weekStartsOn={weekStartsOn}
            base={base}
            back={back}
            featured={
              countdown.event.id === overview.featuredId ? featuredWhy(overview.pinnedId, overview.featuredId) : undefined
            }
            pinned={overview.pinnedId === countdown.event.id}
            onChanged={refresh}
          />
        ))}
      </ul>
    </div>
  )
}
