import type { ModuleReminder, RemindersDefinition } from '@/core/types'
import { createCalendarService } from './services/calendar.service'
import { formatTime, whenLabel } from './utils/format'
import type { Occurrence } from './utils/occurrences'

/** How many of a day's events the morning's line names before it counts the rest. */
const NAMED = 3

/**
 * The morning's line about the events that start on a day, in calendar
 * order (all-day first): "Mum's birthday · Dentist 3:00 PM · +2 more".
 */
export function dayEventsLine(starting: Occurrence[]): string | undefined {
  if (starting.length === 0) return undefined
  const names = starting
    .slice(0, NAMED)
    .map(({ event }) => (event.allDay || !event.startTime ? event.title : `${event.title} ${formatTime(event.startTime)}`))
  if (starting.length > NAMED) names.push(`+${starting.length - NAMED} more`)
  return names.join(' · ')
}

/**
 * What Calendar says on each of `days`, from the occurrences overlapping
 * them (in calendar order): the events that start that day, in the
 * morning — a trip is named on its first day, not on every day it runs —
 * and each timed one again ahead of its start.
 */
export function remindersFor(occurrences: Occurrence[], days: string[]): ModuleReminder[] {
  const reminders: ModuleReminder[] = []
  for (const day of days) {
    const starting = occurrences.filter((occurrence) => occurrence.date === day)
    const text = dayEventsLine(starting)
    if (text) reminders.push({ kind: 'day', when: 'morning', day, text })
    for (const occurrence of starting) {
      const { event } = occurrence
      if (event.allDay || !event.startTime) continue
      reminders.push({
        kind: 'start',
        when: 'time',
        day,
        time: event.startTime,
        id: event.id,
        title: event.title,
        // The clock time, never 'in 15 minutes': it stays true however late it is shown.
        text: whenLabel(occurrence, day),
        path: `event/${event.id}`,
      })
    }
  }
  return reminders
}

export const calendarReminders: RemindersDefinition = {
  kinds: [
    { id: 'day', label: 'The day’s events, in the morning' },
    { id: 'start', label: 'Before an event starts' },
  ],
  async plan(storage, days) {
    if (days.length === 0) return []
    const occurrences = await createCalendarService(storage).occurrences(days[0], days[days.length - 1])
    return remindersFor(occurrences, days)
  },
}
