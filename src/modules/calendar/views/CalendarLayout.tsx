import { CalendarPlus, Check, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { useDraftState } from '@/core/drafts/useDraft'
import { isDateKey, todayKey } from '@/core/utils/dates'
import { Button, IconButton, Input, Tabs } from '@/design/components'
import { cn } from '@/design/cn'
import { comboAria, useShortcut } from '@/design/keyboard'
import { useCalendarService } from '../hooks/useCalendar'
import { durationLabel, formatEventDate, formatShortDay } from '../utils/format'
import { parseQuickEvent } from '../utils/quickAdd'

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
 * Shared frame: a one-line capture bar ("Dentist fri 3pm") and the view
 * tabs. With a day open on the month, a line without a date lands on that
 * day — the placeholder says so. The field stays short ("Add an event…",
 * whole on a phone); the syntax it understands is a hint under it while
 * it has focus — and once the line names a run of days, the run it read
 * ("Dec 20 – Jan 3, 2027 · 15 days"), so a trip is checked before Enter.
 */
export function CalendarLayout() {
  const base = useModuleBasePath('calendar')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const service = useCalendarService()
  // Typed and not added yet: kept if you leave.
  const [text, setText, clearText] = useDraftState('calendar.capture', '')
  const [problem, setProblem] = useState<string>()
  const [flash, setFlash] = useState(false)
  const [focused, setFocused] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)
  const [addedAt, setAddedAt] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useShortcut('n', () => inputRef.current?.focus(), { label: 'New event', scope: 'view' })

  const [segment = '', param] = pathname.slice(base.length).split('/').filter(Boolean)
  const activeId = MONTH_SEGMENTS.includes(segment)
    ? 'month'
    : (tabs.find((tab) => tab.segment === segment)?.id ?? 'month')
  const today = todayKey()
  const openDay = segment === 'day' && isDateKey(param) ? param : undefined
  const typed = text.trim() ? parseQuickEvent(text, today) : undefined
  const runOf = (date: string, endDate: string) =>
    `${formatShortDay(date, today)} – ${formatShortDay(endDate, today)} · ${durationLabel(date, endDate)}`
  const span = typed?.unreadable
    ? `Can't read the days in "${typed.unreadable}"`
    : typed?.endDate
      ? runOf(typed.date, typed.endDate)
      : undefined

  async function add() {
    if (!text.trim()) return
    // Cleared at once (the next line is often typed straight away); put back if it can't be added.
    const sent = text
    clearText()
    setProblem(undefined)
    try {
      const event = await service.quickAdd(sent, { today, day: openDay })
      setFlash(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setFlash(false), 1500)
      setAddedAt(Date.now())
      // On the month, open the day it landed on: you see where it went.
      if (activeId === 'month') navigate(`${base}/day/${event.date}`, { replace: true })
    } catch (error) {
      setText((current) => (current.trim() ? current : sent))
      setProblem(`Couldn't add it: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative">
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void add()
          }}
        >
          <Input
            ref={inputRef}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setProblem(undefined)
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={openDay && openDay !== today ? `Add to ${formatEventDate(openDay, today)}…` : 'Add an event…'}
            aria-label="New event"
            aria-describedby="calendar-capture-hint"
            aria-keyshortcuts={comboAria('n')}
            autoComplete="off"
          />
          <Button
            type="submit"
            variant="primary"
            disabled={!flash && !text.trim()}
            done={flash}
            className="shrink-0"
          >
            {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
            {flash ? 'Added' : 'Add'}
          </Button>
          <IconButton
            label="New event with every option — days, times, repeats, countdown"
            tipAlign="end"
            onClick={() => navigate(`${base}/new`, { state: { back: pathname, date: openDay } })}
          >
            <CalendarPlus className="size-4" />
          </IconButton>
        </form>
        {problem ? (
          <p id="calendar-capture-hint" role="status" className="mt-1.5 text-xs text-ink-soft">
            {problem}
          </p>
        ) : (
          // In the gap above the tabs, so showing it moves nothing.
          <p
            id="calendar-capture-hint"
            className={cn(
              'pointer-events-none absolute inset-x-0 top-full mt-1 truncate text-xs text-ink-faint transition-opacity duration-150',
              focused ? 'opacity-100' : 'opacity-0',
            )}
          >
            {span ??
              (openDay && openDay !== today
                ? 'Try "Dentist 3pm" — or name another day: "Lunch sat 1pm"'
                : `Try "Dentist fri 3pm" or "Trip Dec 20–27"`)}
          </p>
        )}
      </div>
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
