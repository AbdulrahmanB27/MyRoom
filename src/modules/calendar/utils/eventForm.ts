import { DEFAULT_EVENT_COLOR, type CalendarEvent, type EventRepeat, type MonthlyRule } from '../schema'
import type { EventInput } from '../services/calendar.service'
import { weekdayOf } from './occurrences'

/** How a repeat ends, as the editor offers it. */
export type RepeatEnds = 'never' | 'on' | 'after'

/** An event as its editor holds it: every field a plain value, '' for none, numbers as typed. */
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
  /** Every how many days, weeks, months or years, as typed. */
  repeatEvery: string
  /** Weekly: the weekdays ticked, 0 (Sunday) to 6. */
  repeatDays: number[]
  repeatMonthly: MonthlyRule
  repeatEnds: RepeatEnds
  repeatUntil: string
  /** After how many times, as typed. */
  repeatCount: string
  countdown: boolean
}

/** What a new series' "After … times" starts at. */
const DEFAULT_COUNT = '10'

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
    repeatEvery: '1',
    repeatDays: [],
    repeatMonthly: 'day',
    repeatEnds: 'never',
    repeatUntil: '',
    repeatCount: DEFAULT_COUNT,
    countdown,
  }
}

/**
 * A kept form from before a field existed (a draft saved by an older
 * version) filled in with the blank's values, so nothing reads undefined.
 */
export function completeForm(form: Partial<EventForm>, blank: EventForm): EventForm {
  return { ...blank, ...form }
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
    repeatEvery: String(event.repeatEvery ?? 1),
    // The weekly rule's own default shows ticked: the first date's weekday.
    repeatDays: event.repeatDays?.length ? event.repeatDays : event.repeat === 'weekly' ? [weekdayOf(event.date)] : [],
    repeatMonthly: event.repeatMonthly ?? 'day',
    repeatEnds: event.repeatCount ? 'after' : event.repeatUntil ? 'on' : 'never',
    repeatUntil: event.repeatUntil ?? '',
    repeatCount: String(event.repeatCount ?? DEFAULT_COUNT),
    countdown: event.countdown,
  }
}

/** '' or anything not a number reads as 0, which eventProblem names. */
const typedNumber = (text: string) => Number(text.trim()) || 0

export function eventInputOf(form: EventForm): EventInput {
  const repeating = form.repeat !== 'none'
  return {
    title: form.title,
    date: form.date,
    endDate: form.endDate || undefined,
    allDay: form.allDay,
    startTime: form.startTime || undefined,
    endTime: form.endTime || undefined,
    notes: form.notes,
    color: form.color,
    repeat: form.repeat,
    repeatEvery: repeating ? typedNumber(form.repeatEvery) : undefined,
    repeatDays: form.repeat === 'weekly' ? form.repeatDays : undefined,
    repeatMonthly: form.repeat === 'monthly' ? form.repeatMonthly : undefined,
    repeatUntil: repeating && form.repeatEnds === 'on' ? form.repeatUntil : undefined,
    repeatCount: repeating && form.repeatEnds === 'after' ? typedNumber(form.repeatCount) : undefined,
    countdown: form.countdown,
  }
}
