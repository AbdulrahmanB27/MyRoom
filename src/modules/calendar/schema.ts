import type { BaseEntity } from '@/core/types'

/**
 * Calendar: days that matter, and the count down to them. An event sits
 * on a local date (or a run of dates), all day or between two clock
 * times, and may come back every few days, weeks, months or years —
 * birthdays and anniversaries are yearly all-day events. Any event can be
 * counted down to; the nearest (or a pinned) countdown is what the
 * Calendar card puts on the wallpaper.
 */

export type EventRepeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'

export const EVENT_REPEATS: EventRepeat[] = ['none', 'daily', 'weekly', 'monthly', 'yearly']

/**
 * Which day of the month a monthly event comes back on: the first date's
 * day ('day', the 12th), the same weekday in the same place ('nth', the
 * 2nd Tuesday) or the month's last of that weekday ('last', the last
 * Friday).
 */
export type MonthlyRule = 'day' | 'nth' | 'last'

export const MONTHLY_RULES: MonthlyRule[] = ['day', 'nth', 'last']

/** Most times a series can be asked to run ('after N times'), and the most days, weeks… between two. */
export const MAX_REPEAT_COUNT = 999
export const MAX_REPEAT_EVERY = 99

export interface CalendarEvent extends BaseEntity {
  title: string
  /** Local 'YYYY-MM-DD': the (first) day — for a repeating event, its first occurrence, always one of its days. */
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
   * Occurrences after the first (utils/occurrences.ts): every day; every
   * week, on the first date's weekday unless `repeatDays` says others;
   * every month on the first date's day (a 31st falls on the last day of
   * shorter months) or as `repeatMonthly` says; every year on the same
   * day (Feb 29 falls on Feb 28 in other years). The fields below shape
   * it; each is optional, so a record from before them reads as it did —
   * 'weekly' alone is every week on the first date's weekday. They move
   * as one with `date` (they are read against it) in the follow merge
   * (companion/coupled-fields.json). Every N weeks counts Monday-to-Sunday
   * weeks, whatever the week-start setting.
   */
  repeat: EventRepeat
  /** Every how many days, weeks, months or years (1–99). Absent: every one. */
  repeatEvery?: number
  /** Weekly: the weekdays it comes on, 0 (Sunday) to 6, several allowed. Absent: the first date's weekday. */
  repeatDays?: number[]
  /** Monthly: which day of the month. Absent: 'day'. */
  repeatMonthly?: MonthlyRule
  /** The last day an occurrence may start on. At most one of this and `repeatCount`. */
  repeatUntil?: string
  /** How many times in all, the first included — deleted ones count too. */
  repeatCount?: number
  /**
   * First days of the occurrences deleted one at a time ("Delete this one");
   * the series skips them. Absent until the first; then a list, `[]` once
   * every one is undone, so two PCs' deletions merge as a set.
   */
  skipDates?: string[]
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
