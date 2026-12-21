import type { PlannerItem, PlannerSync } from '@/core/types/plannerSync'
import type { CalendarEvent } from '../schema'
import { createCalendarRepository } from '../storage/calendar.repository'
import { cleanEventInput } from './calendar.service'

function project(event: CalendarEvent): PlannerItem {
  const { id, updatedAt, title, notes, date, endDate, startTime, endTime } = event
  return { id, version: updatedAt, value: { kind: 'event', title, notes, date, endDate, startTime, endTime } }
}

export const calendarSync: PlannerSync = {
  kind: 'event',
  async list(storage) {
    const events = await createCalendarRepository(storage).listEvents()
    // Don't turn a repeating series into one event, or guess how long an appointment lasts.
    return events.filter((event) => event.repeat === 'none' && (event.allDay || event.endTime)).map(project)
  },
  async save(storage, incoming, expected) {
    const { value } = incoming
    if (value.kind !== 'event') throw new Error('Calendar needs an event.')
    const events = createCalendarRepository(storage)
    const current = expected && await events.getEvent(expected.id)
    if (expected && (!current || current.archived || current.repeat !== 'none' || current.updatedAt !== expected.version)) {
      throw new Error('The MyRoom event changed. Check again before syncing.')
    }
    const fields = cleanEventInput({ ...value, allDay: !value.startTime })
    if (!current) return project(await events.createEvent(fields))
    // An update must never write defaults over countdown, color or other local-only fields.
    const { title, notes, date, endDate, startTime, endTime, allDay } = fields
    return project(await events.updateEvent(current.id, { title, notes, date, endDate, startTime, endTime, allDay }, current))
  },
}
