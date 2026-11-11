import { removeLinksFor } from '@/core/links/linkService'
import { createSettingsService } from '@/core/settings/settingsService'
import { addDays, isDateKey, todayKey } from '@/core/utils/dates'
import type { CreateInput, StorageInterface } from '@/core/types'
import { createCalendarRepository } from '../storage/calendar.repository'
import { calendarSettingsDefaults, type CalendarSettings, type WeekStart } from '../settings'
import { compareCountdowns, countdownFor, featuredCountdown, type Countdown } from '../utils/countdown'
import {
  compareOccurrences,
  hasAnyOccurrence,
  hasOtherOccurrence,
  isLastOfMonth,
  nthOfMonth,
  occurrencesInRange,
  startsOn,
  weekStartOf,
  weekdayOf,
  type Occurrence,
} from '../utils/occurrences'
import { hasEnded, isLong, progressOf, type Progress } from '../utils/progress'
import { parseQuickEvent } from '../utils/quickAdd'
import {
  DEFAULT_EVENT_COLOR,
  EVENT_REPEATS,
  MAX_REPEAT_COUNT,
  MAX_REPEAT_EVERY,
  MONTHLY_RULES,
  type CalendarEvent,
  type EventRepeat,
  type MonthlyRule,
} from '../schema'

/** What a caller says about an event; the service tidies it into what is stored. */
export interface EventInput {
  title: string
  date: string
  /** The last day of a multi-day event; '' or the first day again means one day. */
  endDate?: string
  /** Default true. */
  allDay?: boolean
  startTime?: string
  endTime?: string
  notes?: string
  color?: string
  repeat?: EventRepeat
  /** Every how many days, weeks, months or years; 1 by default. */
  repeatEvery?: number
  /** Weekly: weekdays 0 (Sunday) to 6; the first date's by default. */
  repeatDays?: number[]
  /** Monthly: 'day' (default), 'nth' or 'last'. */
  repeatMonthly?: MonthlyRule
  /** The last day an occurrence may start on — or `repeatCount`, never both. */
  repeatUntil?: string
  repeatCount?: number
  /** Occurrences deleted one at a time, by their first day. */
  skipDates?: string[]
  countdown?: boolean
}

type EventFields = CreateInput<CalendarEvent>

/** A long event under way now, with how far through it is. */
export interface UnderWay {
  occurrence: Occurrence
  progress: Progress
}

export interface CardOverview {
  /** The countdown the card puts first. */
  featured?: Countdown
  /** The long event under way with the fewest days left — the card shows its bar. */
  underWay?: UnderWay
  /** The next few occurrences, the featured and the under-way event's own left out. */
  upcoming: Occurrence[]
  /** Whether any event exists at all — the card's empty state invites a first one. */
  hasEvents: boolean
}

export interface CountdownsOverview {
  countdowns: Countdown[]
  /** The event pinned to the card, when the card is set to show it. */
  pinnedId?: string
  /** The event the card features right now. */
  featuredId?: string
}

/** What the dashboard's Calendar panel shows (manifest `insight`). */
export interface CalendarInsight {
  /** This week, from its first day by the week-start setting: its days and how many occurrences start in it. */
  week: { from: string; to: string; count: number }
  /**
   * Today and the 30 days after it: how many occurrences start on each — a
   * long one once, on its first day, so a month away doesn't make every
   * day look busy (what's under way is in `underWay`).
   */
  ahead: { date: string; count: number }[]
  featured?: Countdown
  /** Long events under way now, the fewest days left first. */
  underWay: UnderWay[]
  /** The next occurrence from today on — one today whose time is already over left out. */
  next?: Occurrence
  hasEvents: boolean
}

const isTime = (value: string | undefined): value is string =>
  value !== undefined && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

const isWhole = (value: unknown, max: number) => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= max

/** What is wrong with an event, in words — undefined when it can be saved. Editors show it as you type. */
export function eventProblem(input: EventInput): string | undefined {
  const allDay = input.allDay ?? true
  const endDate = input.endDate || undefined
  if (!input.title.trim()) return 'an event needs a title'
  if (!isDateKey(input.date)) return 'an event needs a date'
  if (endDate !== undefined && !isDateKey(endDate)) return 'the last day is not a date'
  if (endDate !== undefined && endDate < input.date) return 'it ends before it starts'
  if (!allDay && !isTime(input.startTime)) return 'a timed event needs a start time'
  if (!allDay && input.endTime && !isTime(input.endTime)) return 'the end time is not a time'
  const oneDay = endDate === undefined || endDate === input.date
  if (!allDay && oneDay && input.endTime && input.startTime && input.endTime < input.startTime) {
    return 'it ends before it starts'
  }
  const repeat = input.repeat ?? 'none'
  if (!EVENT_REPEATS.includes(repeat)) return 'unknown repeat rule'
  if (repeat === 'none') return undefined
  if (input.repeatEvery !== undefined && !isWhole(input.repeatEvery, MAX_REPEAT_EVERY)) {
    return `how often it repeats is a whole number from 1 to ${MAX_REPEAT_EVERY}`
  }
  if (repeat === 'weekly' && input.repeatDays !== undefined) {
    if (!Array.isArray(input.repeatDays) || input.repeatDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
      return 'unknown weekday'
    }
    if (input.repeatDays.length === 0) return 'a weekly event needs at least one day'
    // The first day is the first occurrence: a series never misses its own start.
    if (!input.repeatDays.includes(weekdayOf(input.date))) return 'it must repeat on the weekday it starts'
  }
  if (repeat === 'monthly' && input.repeatMonthly !== undefined && !MONTHLY_RULES.includes(input.repeatMonthly)) {
    return 'unknown monthly rule'
  }
  if (repeat === 'monthly' && input.repeatMonthly === 'last' && !isLastOfMonth(input.date)) {
    return 'it starts on a day that is not the last of its weekday in the month'
  }
  if (input.repeatUntil !== undefined && input.repeatCount !== undefined) {
    return 'a repeat ends on a day or after a number of times, not both'
  }
  if (input.repeatUntil !== undefined && !isDateKey(input.repeatUntil)) return 'the repeat needs its last day'
  if (input.repeatUntil !== undefined && input.repeatUntil < input.date) return 'the repeat ends before it starts'
  if (input.repeatCount !== undefined && !isWhole(input.repeatCount, MAX_REPEAT_COUNT)) {
    return `it can repeat 1 to ${MAX_REPEAT_COUNT} times`
  }
  if (!hasAnyOccurrence({ ...input, repeat })) return 'every time it comes has been deleted'
  return undefined
}

/**
 * The stored shape: validated (throws with the problem), times only on
 * timed events, one-day events without an end, and only the repeat fields
 * the rule uses — each left out where it says what the rule means anyway
 * (every 1, the first date's weekday, the date's day of the month), so a
 * plain weekly event is stored exactly as an older version stores it.
 */
export function cleanEventInput(input: EventInput): EventFields {
  const problem = eventProblem(input)
  if (problem) throw new Error(problem)
  const allDay = input.allDay ?? true
  const endDate = input.endDate && input.endDate !== input.date ? input.endDate : undefined
  const endTime = !allDay && input.endTime && (endDate || input.endTime !== input.startTime) ? input.endTime : undefined
  const repeat = input.repeat ?? 'none'
  const repeating = repeat !== 'none'
  const days = repeat === 'weekly' && input.repeatDays ? [...new Set(input.repeatDays)].sort((a, b) => a - b) : undefined
  let monthly = repeat === 'monthly' && input.repeatMonthly !== 'day' ? input.repeatMonthly : undefined
  // A 5th Tuesday isn't in every month: the last Tuesday is what it can mean.
  if (monthly === 'nth' && nthOfMonth(input.date) > 4) monthly = 'last'
  const skips = repeating && input.skipDates ? [...new Set(input.skipDates.filter(isDateKey))].sort() : undefined
  return {
    title: input.title.trim(),
    date: input.date,
    endDate,
    allDay,
    startTime: allDay ? undefined : input.startTime,
    endTime,
    notes: (input.notes ?? '').trim(),
    color: input.color && /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : DEFAULT_EVENT_COLOR,
    repeat,
    repeatEvery: repeating && input.repeatEvery && input.repeatEvery > 1 ? input.repeatEvery : undefined,
    repeatDays: days && !(days.length === 1 && days[0] === weekdayOf(input.date)) ? days : undefined,
    repeatMonthly: monthly,
    repeatUntil: repeating ? input.repeatUntil : undefined,
    repeatCount: repeating ? input.repeatCount : undefined,
    // Once a series has had one, an emptied list stays a list: two PCs' deletions and Undos then merge as sets.
    skipDates: skips,
    countdown: Boolean(input.countdown),
  }
}

/** How far ahead the card looks for its next few events. */
const CARD_DAYS = 14
const CARD_EVENTS = 3
/** Days the dashboard's strip looks ahead, today included: today and 30 more, so every fifth is labelled from today. */
const INSIGHT_DAYS = 31

/** Long events under way at `now` among these occurrences, the fewest days left first, then the longest. */
function underWayOf(occurrences: Occurrence[], now: Date): UnderWay[] {
  return occurrences
    .filter(isLong)
    .flatMap((occurrence) => {
      const progress = progressOf(occurrence, now)
      return progress ? [{ occurrence, progress }] : []
    })
    .sort((a, b) => a.progress.daysLeft - b.progress.daysLeft || b.progress.days - a.progress.days)
}

/**
 * Calendar business logic: event rules, occurrences in a range, the
 * countdowns and what the Calendar card features. Data only through the
 * repository; the card choice and the week start through the shared
 * settings service.
 */
export function createCalendarService(storage: StorageInterface) {
  const repository = createCalendarRepository(storage)
  const settings = createSettingsService(storage)

  const activeEvents = () => repository.listEvents(false)
  const readSettings = async () =>
    (await settings.getModuleSettings('calendar', calendarSettingsDefaults)) as CalendarSettings

  async function createEvent(input: EventInput): Promise<CalendarEvent> {
    return repository.createEvent(cleanEventInput(input))
  }

  async function mustGet(id: string): Promise<CalendarEvent> {
    const event = await repository.getEvent(id)
    if (!event) throw new Error(`event not found: ${id}`)
    return event
  }

  async function updateEvent(id: string, patch: Partial<EventInput>): Promise<CalendarEvent> {
    const event = await mustGet(id)
    return repository.updateEvent(id, cleanEventInput({ ...event, ...patch }))
  }

  return {
    /** Active events by date, or the archived ones newest-archived first. */
    async listEvents({ archived = false }: { archived?: boolean } = {}): Promise<CalendarEvent[]> {
      if (!archived) return activeEvents()
      const all = await repository.listEvents(true)
      return all
        .filter((event) => event.archived)
        .sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''))
    },
    getEvent: repository.getEvent,

    /** Active events whose title or notes hold the text, by (first) date. */
    async searchEvents(text: string): Promise<CalendarEvent[]> {
      const needle = text.trim().toLowerCase()
      if (!needle) return []
      const events = await activeEvents()
      return events.filter((event) => `${event.title}\n${event.notes}`.toLowerCase().includes(needle))
    },

    createEvent,

    /** A patch over the stored event, checked as a whole — the result must still be a valid event. */
    updateEvent,

    /** `archivedAt` puts an undone restore back on the day it was first archived. */
    archiveEvent: (id: string, archivedAt?: string) => repository.archiveEvent(id, true, archivedAt),
    restoreEvent: (id: string) => repository.archiveEvent(id, false),
    /** Permanent — the whole event, every occurrence of a series, and its links. Asked first, wherever it is offered. */
    async deleteEvent(id: string): Promise<void> {
      await repository.deleteEvent(id)
      await removeLinksFor(storage, 'calendar', [id])
    },

    /**
     * Deletes one occurrence of a series — the one starting on `date` — by
     * keeping its day in `skipDates`; the rest of the series stays. Undone
     * by `restoreOccurrence`. Refused for a day with no occurrence (one
     * already deleted, or never in the series), so an Undo only ever takes
     * back the day this added.
     */
    async skipOccurrence(id: string, date: string): Promise<CalendarEvent> {
      const event = await mustGet(id)
      if (event.repeat === 'none') throw new Error('only a repeating event has occurrences to delete one at a time')
      if (!startsOn(event, date)) throw new Error(`no occurrence starts on ${date}`)
      return updateEvent(id, { skipDates: [...(event.skipDates ?? []), date] })
    },
    async restoreOccurrence(id: string, date: string): Promise<CalendarEvent> {
      const event = await mustGet(id)
      return updateEvent(id, { skipDates: (event.skipDates ?? []).filter((skipped) => skipped !== date) })
    },

    /** Whether deleting the occurrence on `date` would leave the series anything — else it is the whole event. */
    async hasOtherOccurrence(event: CalendarEvent, date: string): Promise<boolean> {
      return hasOtherOccurrence(event, date)
    },

    /**
     * Quick add: one line, a date (or a run of days) and a time read out of
     * it (utils/quickAdd). A line without a date lands on `day` — the day the
     * month has open — or today; one naming a run of days that isn't one
     * ("Nov 28 - Nov 31") is refused rather than filed there.
     */
    async quickAdd(text: string, at: { today?: string; day?: string } = {}): Promise<CalendarEvent> {
      const today = at.today ?? todayKey()
      const parsed = parseQuickEvent(text, today, at.day && isDateKey(at.day) ? at.day : today)
      if (parsed.unreadable) throw new Error(`can't read the days in "${parsed.unreadable}"`)
      return createEvent({
        // A line that is all date ("tomorrow 3pm") keeps its words as the title rather than being refused.
        title: parsed.title || text,
        date: parsed.date,
        endDate: parsed.endDate,
        allDay: !parsed.startTime,
        startTime: parsed.startTime,
      })
    },

    /** Where the owner's weeks start: the order a repeat rule names its weekdays in (repeatLabel). */
    async weekStartsOn(): Promise<WeekStart> {
      return (await readSettings()).weekStartsOn
    },

    /** Every occurrence of the active events overlapping [from, to]. */
    async occurrences(from: string, to: string): Promise<Occurrence[]> {
      return occurrencesInRange(await activeEvents(), from, to)
    },

    /** The next occurrence of one event from today (one under way counts), and how far through it is now. */
    async nextOf(event: CalendarEvent, today = todayKey(), now = new Date()) {
      const countdown = countdownFor(event, today)
      const occurrence: Occurrence = { event, date: countdown.date, endDate: countdown.endDate }
      return { countdown, progress: countdown.passed ? undefined : progressOf(occurrence, now) }
    },

    async getCountdowns(today = todayKey()): Promise<CountdownsOverview> {
      const [events, prefs] = await Promise.all([activeEvents(), readSettings()])
      const list = events
        .filter((event) => event.countdown)
        .map((event) => countdownFor(event, today))
        .sort(compareCountdowns)
      return {
        countdowns: list,
        pinnedId: prefs.cardShows === 'pinned' && prefs.pinnedCountdown ? prefs.pinnedCountdown : undefined,
        featuredId: featuredCountdown(list, prefs.cardShows, prefs.pinnedCountdown)?.event.id,
      }
    },

    /** Pin an event to the card (the card then shows it), or unpin — back to the nearest. */
    async pinCountdown(eventId: string | null): Promise<void> {
      await settings.updateModuleSettings('calendar', {
        pinnedCountdown: eventId ?? '',
        cardShows: eventId ? 'pinned' : 'nearest',
      })
    },

    async getCardOverview(today = todayKey(), now = new Date()): Promise<CardOverview> {
      const [events, prefs] = await Promise.all([activeEvents(), readSettings()])
      const list = events.filter((event) => event.countdown).map((event) => countdownFor(event, today))
      const featured = featuredCountdown(list, prefs.cardShows, prefs.pinnedCountdown)
      const ahead = occurrencesInRange(events, today, addDays(today, CARD_DAYS - 1))
      const underWay = underWayOf(ahead, now)[0]
      const upcoming = ahead
        .filter((occurrence) => occurrence.event.id !== featured?.event.id)
        .filter((occurrence) => occurrence !== underWay?.occurrence)
        .slice(0, CARD_EVENTS)
      return { featured, underWay, upcoming, hasEvents: events.length > 0 }
    },

    /** The dashboard's Calendar panel: this week's count, the month ahead day by day, the countdown, what's under way. */
    async getInsight(today = todayKey(), now = new Date()): Promise<CalendarInsight> {
      const [events, prefs] = await Promise.all([activeEvents(), readSettings()])
      const weekFrom = weekStartOf(today, prefs.weekStartsOn)
      const weekTo = addDays(weekFrom, 6)
      const last = addDays(today, INSIGHT_DAYS - 1)
      const ahead = occurrencesInRange(events, today, last)
      const days = Array.from({ length: INSIGHT_DAYS }, (_, index) => addDays(today, index))
      const countdowns = events.filter((event) => event.countdown).map((event) => countdownFor(event, today))
      const thisWeek = occurrencesInRange(events, weekFrom, weekTo)
      return {
        week: { from: weekFrom, to: weekTo, count: thisWeek.filter((occurrence) => occurrence.date >= weekFrom).length },
        ahead: days.map((date) => ({ date, count: ahead.filter((occurrence) => occurrence.date === date).length })),
        featured: featuredCountdown(countdowns, prefs.cardShows, prefs.pinnedCountdown),
        underWay: underWayOf(ahead, now),
        next: ahead
          .filter((occurrence) => occurrence.date >= today && !hasEnded(occurrence, now))
          .sort(compareOccurrences)[0],
        hasEvents: events.length > 0,
      }
    },

    /** The colour of today's first event, for the room's glow; undefined on a free day. */
    async todayColor(today = todayKey()): Promise<string | undefined> {
      return occurrencesInRange(await activeEvents(), today, today)[0]?.event.color
    },
  }
}

export type CalendarService = ReturnType<typeof createCalendarService>
