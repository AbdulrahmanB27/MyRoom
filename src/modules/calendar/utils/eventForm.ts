import { DEFAULT_EVENT_COLOR, type CalendarEvent, type EventRepeat } from '../schema'
import type { EventInput } from '../services/calendar.service'

/** An event as its editor holds it: every field a plain value, '' for none. */
export interface EventForm {
  title: string
  date: string
  endDate: string
  allDay: boolean
  startTime: string
  endTime: string
  notes: string
  color: string
  repeat: EventRepeat
  countdown: boolean
}

export function emptyEventForm(date: string, countdown = false): EventForm {
  return {
    title: '',
    date,
    endDate: '',
    allDay: true,
    startTime: '',
    endTime: '',
    notes: '',
    color: DEFAULT_EVENT_COLOR,
    repeat: 'none',
    countdown,
  }
}

export function eventFormOf(event: CalendarEvent): EventForm {
  return {
    title: event.title,
    date: event.date,
    endDate: event.endDate ?? '',
    allDay: event.allDay,
    startTime: event.startTime ?? '',
    endTime: event.endTime ?? '',
    notes: event.notes,
    color: event.color,
    repeat: event.repeat,
    countdown: event.countdown,
  }
}

export function eventInputOf(form: EventForm): EventInput {
  return {
    ...form,
    endDate: form.endDate || undefined,
    startTime: form.startTime || undefined,
    endTime: form.endTime || undefined,
  }
}
