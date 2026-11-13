import { useState } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { isDateKey } from '@/core/utils/dates'
import { Tabs } from '@/design/components'
import { EventCapture } from '../components/EventCapture'

const tabs = [
  { id: 'month', label: 'Month', segment: '' },
  { id: 'upcoming', label: 'Upcoming', segment: 'upcoming' },
  { id: 'countdowns', label: 'Countdowns', segment: 'countdowns' },
  { id: 'archived', label: 'Archived', segment: 'archived' },
]

/** The month's own addresses (a month, a day in it) keep the Month tab lit. */
const MONTH_SEGMENTS = ['', 'month', 'day']

export interface CalendarOutletContext {
  /** Bumps whenever the capture bar adds an event; views use it to refresh. */
  addedAt: number
}

export function useCalendarOutletContext(): CalendarOutletContext {
  return useOutletContext<CalendarOutletContext>()
}

/**
 * Shared frame: the capture bar (components/EventCapture) and the view
 * tabs. With a day open on the month, a line without a date lands on that
 * day, and the month opens the day it landed on — you see where it went.
 */
export function CalendarLayout() {
  const base = useModuleBasePath('calendar')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [addedAt, setAddedAt] = useState(0)

  const [segment = '', param] = pathname.slice(base.length).split('/').filter(Boolean)
  const activeId = MONTH_SEGMENTS.includes(segment)
    ? 'month'
    : (tabs.find((tab) => tab.segment === segment)?.id ?? 'month')
  const openDay = segment === 'day' && isDateKey(param) ? param : undefined

  return (
    <div className="space-y-6">
      <EventCapture
        day={openDay}
        onAdded={(event) => {
          setAddedAt(Date.now())
          // On the month, open the day it landed on: you see where it went.
          if (activeId === 'month') navigate(`${base}/day/${event.date}`, { replace: true })
        }}
      />
      <Tabs
        items={tabs}
        activeId={activeId}
        accent="var(--color-calendar)"
        onSelect={(id) => {
          const tab = tabs.find((candidate) => candidate.id === id)
          // The Month tab is the home view, whatever "Opens on" says.
          navigate(tab?.segment ? `${base}/${tab.segment}` : base, tab?.segment ? undefined : { state: HOME_STATE })
        }}
      />
      <Outlet context={{ addedAt } satisfies CalendarOutletContext} />
    </div>
  )
}
