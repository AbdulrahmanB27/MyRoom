import type { BaseEntity } from '@/core/types'

/**
 * Calendar: days that matter, and the count down to them. An event sits
 * on a local date (or a run of dates), all day or between two clock
 * times, and may come back every week, month or year — birthdays and
 * anniversaries are yearly all-day events. Any event can be counted down
 * to; the nearest (or a pinned) countdown is what the Calendar card puts
 * on the wallpaper.
 */

export type EventRepeat = 'none' | 'weekly' | 'monthly' | 'yearly'

export const EVENT_REPEATS: EventRepeat[] = ['none', 'weekly', 'monthly', 'yearly']

export interface CalendarEvent extends BaseEntity {
  title: string
  /** Local 'YYYY-MM-DD': the (first) day — for a repeating event, its first occurrence. */
  date: string
  /** Local 'YYYY-MM-DD': the last day of a multi-day event. Absent for a one-day event. */
  endDate?: string
  allDay: boolean
  /** 'HH:MM' (24-hour) on `date`; set exactly when the event is not all day. */
  startTime?: string
  /** 'HH:MM' on the last day; optional. */
  endTime?: string
  notes: string
  /** Hex from CALENDAR_COLORS. */
  color: string
  /**
   * Occurrences after the first: every 7 days, the same day each month (a
   * 31st falls on the last day of shorter months) or the same day each
   * year (Feb 29 falls on Feb 28 in other years).
   */
  repeat: EventRepeat
  /** Counted down to on the Countdowns tab and offered to the Calendar card. */
  countdown: boolean
}

/**
 * The event colours: the module's own berry first, then the other
 * modules' hues — mid-tones that read on light and dark paper alike.
 */
export const CALENDAR_COLORS = [
  { value: '#a3476f', name: 'Berry' },
  { value: '#3d6cb4', name: 'Blue' },
  { value: '#40767f', name: 'Teal' },
  { value: '#41845a', name: 'Green' },
  { value: '#a8770e', name: 'Amber' },
  { value: '#bb5c52', name: 'Brick' },
  { value: '#7a58b8', name: 'Purple' },
  { value: '#8a6d4f', name: 'Walnut' },
] as const

export const DEFAULT_EVENT_COLOR = CALENDAR_COLORS[0].value

export const CALENDAR_EVENTS_COLLECTION = 'calendar.events'
