import { CalendarDays } from 'lucide-react'
import { todayKey } from '@/core/utils/dates'
import type { ModuleManifest } from '@/core/types'
import { CalendarInsight, CalendarStat } from './insight/CalendarInsight'
import { calendarReminders } from './reminders'
import { calendarSync } from './services/sync'
import { createCalendarService } from './services/calendar.service'
import { calendarSettings, type WeekStart } from './settings'
import { CALENDAR_EVENTS_COLLECTION, type CalendarEvent } from './schema'
import { countdownLabel } from './utils/countdown'
import { formatEventDate, repeatLabel } from './utils/format'
import { nextOccurrence } from './utils/occurrences'
import { CalendarFullView } from './views/CalendarFullView'
import { CalendarModule } from './views/CalendarModule'
import { CalendarWidget } from './widget/CalendarWidget'

/** A search hit or link end: dated by its next time round (a 1990 birthday says this year's), else its own day. */
const toItemRef = (event: CalendarEvent, weekStartsOn: WeekStart) => {
  const today = todayKey()
  const date = formatEventDate(nextOccurrence(event, today)?.date ?? event.date, today)
  const rule = repeatLabel(event, { weekStartsOn, today })
  return {
    id: event.id,
    type: 'event',
    title: event.title,
    subtitle: rule ? `${date} · ${rule}` : date,
    path: `event/${event.id}`,
  }
}

export const calendarManifest: ModuleManifest = {
  id: 'calendar',
  name: 'Calendar',
  version: '0.1.0',
  description: 'The days that matter, and the count down to them.',
  icon: CalendarDays,
  accentColor: 'var(--color-calendar)',
  category: 'planning',
  supportsStandalone: true,
  supportsHub: true,
  // On from the start (no defaultEnabled: false): an existing install shows it after updating.
  basePath: 'calendar',
  collections: [CALENDAR_EVENTS_COLLECTION],
  navItems: [
    { id: 'month', label: 'Month', path: '' },
    { id: 'upcoming', label: 'Upcoming', path: 'upcoming' },
    { id: 'countdowns', label: 'Countdowns', path: 'countdowns' },
    { id: 'archived', label: 'Archived', path: 'archived' },
  ],
  fullView: { Component: CalendarFullView },
  View: CalendarModule,
  widget: {
    title: 'Calendar',
    size: 'medium',
    roomSlot: 'desk-calendar',
    Component: CalendarWidget,
  },
  insight: {
    title: 'Calendar ahead',
    Component: CalendarInsight,
    Stat: CalendarStat,
  },
  settings: calendarSettings,
  capabilities: {
    sync: calendarSync,
    async search(storage, text) {
      const service = createCalendarService(storage)
      const [events, weekStartsOn] = await Promise.all([service.searchEvents(text), service.weekStartsOn()])
      return events.map((event) => toItemRef(event, weekStartsOn))
    },
    async resolveItem(storage, _type, id) {
      const service = createCalendarService(storage)
      const [event, weekStartsOn] = await Promise.all([service.getEvent(id), service.weekStartsOn()])
      return event && !event.archived ? toItemRef(event, weekStartsOn) : undefined
    },
    quickAdd: {
      placeholder: `An event — "Dentist fri 3pm", "Mum's birthday Nov 3", "Trip Dec 20–27"…`,
      async add(storage, text) {
        await createCalendarService(storage).quickAdd(text)
      },
    },
    /** Today's first event colours the calendar's hotspot; a free day leaves it its accent. */
    async roomGlow(storage) {
      return createCalendarService(storage).todayColor()
    },
    /** The featured countdown, should the room pin live text again. */
    async roomCard(storage) {
      const { featured } = await createCalendarService(storage).getCardOverview()
      if (!featured) return undefined
      return { text: countdownLabel(featured), attribution: featured.event.title }
    },
    reminders: calendarReminders,
  },
}
