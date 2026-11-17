import { addDays, dateKey, formatDayLabel, parseDateKey } from '@/core/utils/dates'
import type { ModuleReminder } from '@/core/types'

/**
 * The reminders plan: what the modules have to say about the days ahead
 * (their manifests' `capabilities.reminders`), turned into notifications
 * with a moment each. Pure — the data, the clock and the user's choice
 * come in, a list comes out — so whoever raises them (the desktop app, or
 * this page in a browser) only has to keep time.
 */

/** This device's choice (Settings → Reminders). Kept per device, never in the room's settings. */
export interface ReminderPrefs {
  /** Off until someone turns it on. */
  on: boolean
  /**
   * The kinds switched off, each `<module id>.<kind id>`. One not named is
   * on: a module that learns to remind later does so from the start.
   */
  off: string[]
  /** 'HH:MM': when the day's one morning notification comes. */
  morningAt: string
  /** 'HH:MM': when the evening ones come. */
  eveningAt: string
  /** Minutes before a time (an event's start) its notification comes; 0 is at that time. */
  leadMinutes: number
}

export const DEFAULT_REMINDER_PREFS: ReminderPrefs = {
  on: false,
  off: [],
  morningAt: '09:00',
  eveningAt: '20:00',
  leadMinutes: 15,
}

/** The lead times Settings offers. */
export const LEAD_CHOICES = [0, 5, 10, 15, 30, 60] as const
/** The longest lead a stored choice may ask for: half a day. */
const MAX_LEAD = 12 * 60

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/

/** A stored 'HH:MM', or the fallback when it isn't one. */
const clockOr = (value: unknown, fallback: string) => (typeof value === 'string' && CLOCK.test(value) ? value : fallback)

/** The choice as stored, whatever was stored: every field there, each one usable. */
export function readPrefs(value: unknown): ReminderPrefs {
  const stored = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const lead = typeof stored.leadMinutes === 'number' && Number.isFinite(stored.leadMinutes) ? stored.leadMinutes : NaN
  return {
    on: stored.on === true,
    off: Array.isArray(stored.off) ? [...new Set(stored.off.filter((key): key is string => typeof key === 'string'))] : [],
    morningAt: clockOr(stored.morningAt, DEFAULT_REMINDER_PREFS.morningAt),
    eveningAt: clockOr(stored.eveningAt, DEFAULT_REMINDER_PREFS.eveningAt),
    leadMinutes: Number.isNaN(lead) ? DEFAULT_REMINDER_PREFS.leadMinutes : Math.max(0, Math.min(MAX_LEAD, Math.round(lead))),
  }
}

/** The key a kind's switch is kept by. */
export const kindKey = (moduleId: string, kindId: string) => `${moduleId}.${kindId}`

/** Whether a kind is switched on (with reminders on at all). */
export const kindOn = (prefs: ReminderPrefs, moduleId: string, kindId: string) => !prefs.off.includes(kindKey(moduleId, kindId))

/** The choice with one kind switched on or off. */
export function withKind(prefs: ReminderPrefs, moduleId: string, kindId: string, on: boolean): ReminderPrefs {
  const key = kindKey(moduleId, kindId)
  const off = prefs.off.filter((other) => other !== key)
  return { ...prefs, off: on ? off : [...off, key] }
}

/** One notification, with its moment: what the raiser keeps and raises. */
export interface PlannedReminder {
  /**
   * What it is raised once by, ever: a day's morning, a module's evening,
   * one time of one item. A plan made again names the same things the same.
   */
  id: string
  /** When to raise it: ms since 1970. */
  at: number
  /**
   * The last moment it is still worth raising: a PC asleep at `at` shows it
   * on waking, until then.
   */
  until: number
  title: string
  /** One line, or several with '\n' between them. */
  body: string
  /** Where a click goes: a route of the app ('/simple/tasks'). */
  path: string
}

/** One module's answer (`reminders.plan`), with what the plan needs of the module. */
export interface ModuleReminders {
  moduleId: string
  name: string
  basePath: string
  reminders: ModuleReminder[]
}

export interface PlanInput {
  /** Now, ms since 1970: what is already past its `until` is left out. */
  now: number
  prefs: ReminderPrefs
  /** The modules that remind, in the user's module order — the order of the morning's lines. */
  modules: ModuleReminders[]
  /** The hub shell a click opens: the one the hub opens in. */
  shell: 'room' | 'simple'
  /** How a day is written in the morning's title; the reader's own way unless told (tests). */
  dayLabel?: (day: string) => string
}

/** How many days a plan looks ahead, today included. */
export const PLAN_DAYS = 3
/** The most notifications a plan carries; the soonest are kept. */
export const MAX_PLANNED = 100
/** How long after a time its notification is still worth raising: the event has only just begun. */
const LATE_FOR_A_TIME = 5 * 60_000

/** The days a plan made at `now` covers: today first. */
export function planDays(now: number, count = PLAN_DAYS): string[] {
  const today = dateKey(new Date(now))
  return Array.from({ length: count }, (_, index) => addDays(today, index))
}

/** A local 'HH:MM' on a local day, as ms since 1970. */
export function clockOn(day: string, time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  const date = parseDateKey(day)
  date.setHours(hours, minutes, 0, 0)
  return date.getTime()
}

/** The last millisecond of a local day. */
const endOf = (day: string) => parseDateKey(addDays(day, 1)).getTime() - 1

/** The app route a module's reminder opens. */
function modulePath(shell: PlanInput['shell'], basePath: string, path: string | undefined): string {
  return `/${shell}/${basePath}${path ? `/${path}` : ''}`
}

/**
 * The plan: every module's reminders of the kinds switched on, each with
 * its moment —
 *
 * - a day's `morning` lines share one notification at the morning's hour,
 *   good until the day ends, which opens the dashboard;
 * - an `evening` one is the module's own at the evening's hour, good
 *   until the day ends;
 * - a `time` one comes the lead time ahead of its moment, and is good
 *   until just after it.
 *
 * Soonest first; nothing whose moment has passed for good.
 */
export function planReminders({ now, prefs, modules, shell, dayLabel = formatDayLabel }: PlanInput): PlannedReminder[] {
  if (!prefs.on) return []
  const planned: PlannedReminder[] = []
  const mornings = new Map<string, string[]>()
  for (const module of modules) {
    for (const reminder of module.reminders) {
      if (!kindOn(prefs, module.moduleId, reminder.kind)) continue
      if (reminder.when === 'morning') {
        mornings.set(reminder.day, [...(mornings.get(reminder.day) ?? []), reminder.text])
      } else if (reminder.when === 'evening') {
        planned.push({
          id: `${kindKey(module.moduleId, reminder.kind)}:${reminder.day}`,
          at: clockOn(reminder.day, prefs.eveningAt),
          until: endOf(reminder.day),
          title: module.name,
          body: reminder.text,
          path: modulePath(shell, module.basePath, reminder.path),
        })
      } else {
        const moment = clockOn(reminder.day, reminder.time)
        planned.push({
          // Not the lead: a notification raised is not raised again because the lead was changed.
          id: `${kindKey(module.moduleId, reminder.kind)}:${reminder.id}:${reminder.day}T${reminder.time}`,
          at: moment - prefs.leadMinutes * 60_000,
          until: moment + LATE_FOR_A_TIME,
          title: reminder.title,
          body: reminder.text,
          path: modulePath(shell, module.basePath, reminder.path),
        })
      }
    }
  }
  for (const [day, lines] of mornings) {
    planned.push({
      id: `morning:${day}`,
      at: clockOn(day, prefs.morningAt),
      until: endOf(day),
      title: `Today · ${dayLabel(day)}`,
      body: lines.join('\n'),
      path: shell === 'room' ? '/room/dashboard' : '/simple',
    })
  }
  return planned
    .filter((reminder) => reminder.until >= now)
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
    .slice(0, MAX_PLANNED)
}

/** The planned notifications to raise now: their moment has come, they are still good, and they were never raised. */
export function dueReminders(plan: PlannedReminder[], now: number, raised: ReadonlySet<string>): PlannedReminder[] {
  return plan.filter((reminder) => reminder.at <= now && now <= reminder.until && !raised.has(reminder.id))
}
