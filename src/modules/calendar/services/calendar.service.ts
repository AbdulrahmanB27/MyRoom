import { createSettingsService } from '@/core/settings/settingsService'
import { addDays, isDateKey, todayKey } from '@/core/utils/dates'
import type { CreateInput, StorageInterface } from '@/core/types'
import { createCalendarRepository } from '../storage/calendar.repository'
import { calendarSettingsDefaults, type CalendarSettings } from '../settings'
import { compareCountdowns, countdownFor, featuredCountdown, type Countdown } from '../utils/countdown'
import { occurrencesInRange, type Occurrence } from '../utils/occurrences'
import { parseQuickEvent } from '../utils/quickAdd'
import { DEFAULT_EVENT_COLOR, EVENT_REPEATS, type CalendarEvent, type EventRepeat } from '../schema'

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
  countdown?: boolean
}

type EventFields = CreateInput<CalendarEvent>

export interface CardOverview {
  /** The countdown the card puts first. */
  featured?: Countdown
  /** The next few occurrences, the featured event's own left out. */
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

const isTime = (value: string | undefined): value is string =>
  value !== undefined && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

/** What is wrong with an event, in words — undefined when it can be saved. Editors show it as you type. */
export function eventProblem(input: EventInput): string | undefined {
  const allDay = input.allDay ?? true
  const endDate = input.endDate || undefined
  if (!input.title.trim()) return 'an event needs a title'
  if (!isDateKey(input.date)) return 'an event needs a date'
  if (endDate !== undefined && !isDateKey(endDate)) return 'the last day is not a date'
  if (endDate !== undefined && endDate < input.date) return 'the last day comes before the first'
  if (!allDay && !isTime(input.startTime)) return 'a timed event needs a start time'
  if (!allDay && input.endTime && !isTime(input.endTime)) return 'the end time is not a time'
  const oneDay = endDate === undefined || endDate === input.date
  if (!allDay && oneDay && input.endTime && input.startTime && input.endTime < input.startTime) {
    return 'it ends before it starts'
  }
  if (input.repeat !== undefined && !EVENT_REPEATS.includes(input.repeat)) return 'unknown repeat rule'
  return undefined
}

/** The stored shape: validated (throws with the problem), times only on timed events, one-day events without an end. */
export function cleanEventInput(input: EventInput): EventFields {
  const problem = eventProblem(input)
  if (problem) throw new Error(problem)
  const allDay = input.allDay ?? true
  const endDate = input.endDate && input.endDate !== input.date ? input.endDate : undefined
  const endTime = !allDay && input.endTime && (endDate || input.endTime !== input.startTime) ? input.endTime : undefined
  return {
    title: input.title.trim(),
    date: input.date,
    endDate,
    allDay,
    startTime: allDay ? undefined : input.startTime,
    endTime,
    notes: (input.notes ?? '').trim(),
    color: input.color && /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : DEFAULT_EVENT_COLOR,
    repeat: input.repeat ?? 'none',
    countdown: Boolean(input.countdown),
  }
}

/** How far ahead the card looks for its next few events. */
const CARD_DAYS = 14
const CARD_EVENTS = 3

/**
 * Calendar business logic: event rules, occurrences in a range, the
 * countdowns and what the Calendar card features. Data only through the
 * repository; the card choice through the shared settings service.
 */
export function createCalendarService(storage: StorageInterface) {
  const repository = createCalendarRepository(storage)
  const settings = createSettingsService(storage)

  const activeEvents = () => repository.listEvents(false)
  const readSettings = async () =>
    (await settings.getModuleSettings('calendar', calendarSettingsDefaults)) as CalendarSettings

  async function countdowns(today: string): Promise<Countdown[]> {
    const events = await activeEvents()
    return events
      .filter((event) => event.countdown)
      .map((event) => countdownFor(event, today))
      .sort(compareCountdowns)
  }

  async function createEvent(input: EventInput): Promise<CalendarEvent> {
    return repository.createEvent(cleanEventInput(input))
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
    async updateEvent(id: string, patch: Partial<EventInput>): Promise<CalendarEvent> {
      const event = await repository.getEvent(id)
      if (!event) throw new Error(`event not found: ${id}`)
      return repository.updateEvent(id, cleanEventInput({ ...event, ...patch }))
    },

    /** `archivedAt` puts an undone restore back on the day it was first archived. */
    archiveEvent: (id: string, archivedAt?: string) => repository.archiveEvent(id, true, archivedAt),
    restoreEvent: (id: string) => repository.archiveEvent(id, false),
    /** Permanent. Offered on archived events only, after asking. */
    deleteEvent: (id: string) => repository.deleteEvent(id),

    /**
     * Quick add: one line, a date and time read out of it (utils/quickAdd).
     * A line without a date lands on `day` — the day the month has open —
     * or today.
     */
    async quickAdd(text: string, at: { today?: string; day?: string } = {}): Promise<CalendarEvent> {
      const today = at.today ?? todayKey()
      const parsed = parseQuickEvent(text, today, at.day && isDateKey(at.day) ? at.day : today)
      return createEvent({
        // A line that is all date ("tomorrow 3pm") keeps its words as the title rather than being refused.
        title: parsed.title || text,
        date: parsed.date,
        allDay: !parsed.startTime,
        startTime: parsed.startTime,
      })
    },

    /** Every occurrence of the active events overlapping [from, to]. */
    async occurrences(from: string, to: string): Promise<Occurrence[]> {
      return occurrencesInRange(await activeEvents(), from, to)
    },

    async getCountdowns(today = todayKey()): Promise<CountdownsOverview> {
      const [list, prefs] = await Promise.all([countdowns(today), readSettings()])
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

    async getCardOverview(today = todayKey()): Promise<CardOverview> {
      const [events, prefs] = await Promise.all([activeEvents(), readSettings()])
      const list = events.filter((event) => event.countdown).map((event) => countdownFor(event, today))
      const featured = featuredCountdown(list, prefs.cardShows, prefs.pinnedCountdown)
      const upcoming = occurrencesInRange(events, today, addDays(today, CARD_DAYS - 1))
        .filter((occurrence) => occurrence.event.id !== featured?.event.id)
        .slice(0, CARD_EVENTS)
      return { featured, upcoming, hasEvents: events.length > 0 }
    },

    /** The colour of today's first event, for the room's glow; undefined on a free day. */
    async todayColor(today = todayKey()): Promise<string | undefined> {
      return occurrencesInRange(await activeEvents(), today, today)[0]?.event.color
    },
  }
}

export type CalendarService = ReturnType<typeof createCalendarService>
