import { create } from 'zustand'
import { getHostReminders, saveHostReminderPrefs } from '@/core/storage/companionReminders'
import { DEFAULT_REMINDER_PREFS, readPrefs, type ReminderPrefs } from './plan'

/**
 * Who raises this device's reminders, and its choice. With the MyRoom
 * desktop app on this PC, the app does — it is always running — and keeps
 * the choice itself (`companion.json`), so the window, the wallpaper, a
 * browser tab and the new tab of this PC all show one switch. Anywhere
 * else this page does, while it is open, and the choice lives in this
 * browser. Either way it is this device's own: reminders are no part of
 * the room's settings, which every device showing the room shares.
 */
export type Raiser = 'app' | 'browser'

interface RemindersState {
  /** Undefined until asked (or while the desktop app can't be reached). */
  raiser?: Raiser
  prefs: ReminderPrefs
  /** Bumped when the choice is saved in this window: its own planner plans again (no `storage` event comes home). */
  saved: number
}

export const useReminders = create<RemindersState>(() => ({ prefs: DEFAULT_REMINDER_PREFS, saved: 0 }))

/** Where a browser on its own keeps the choice. */
const DEVICE_KEY = 'myroom.reminders'
/** Written at every change, so this origin's other windows read the choice again. */
export const REMINDERS_CHANGED_KEY = 'myroom.reminders.changed'

function readDevice(): ReminderPrefs {
  try {
    return readPrefs(JSON.parse(localStorage.getItem(DEVICE_KEY) ?? 'null'))
  } catch {
    return DEFAULT_REMINDER_PREFS
  }
}

export interface LoadedReminders {
  raiser: Raiser
  prefs: ReminderPrefs
  /** With the desktop app: the data revision this answer came at — what a plan made now is made against. */
  rev?: number
}

/**
 * Ask who raises reminders here and what the choice is — the desktop
 * app's own answer when it is there, so a page never plans against a
 * choice another window has since changed. Rejects when the app can't be
 * reached just now: nobody knows, and the caller asks again later.
 */
export async function loadReminders(): Promise<LoadedReminders> {
  const host = await getHostReminders()
  const loaded: LoadedReminders = host
    ? { raiser: 'app', prefs: readPrefs(host.prefs), rev: host.rev }
    : { raiser: 'browser', prefs: readDevice() }
  useReminders.setState({ raiser: loaded.raiser, prefs: loaded.prefs })
  return loaded
}

/** A new choice: shown at once, kept where this device keeps it, and told to this origin's other windows. */
export async function saveReminders(prefs: ReminderPrefs): Promise<void> {
  const { raiser } = useReminders.getState()
  useReminders.setState({ prefs })
  if (raiser === 'app') await saveHostReminderPrefs(prefs)
  try {
    if (raiser !== 'app') localStorage.setItem(DEVICE_KEY, JSON.stringify(prefs))
    localStorage.setItem(REMINDERS_CHANGED_KEY, String(Date.now()))
  } catch {
    // Storage blocked: the choice holds for this page's life.
  }
  useReminders.setState((state) => ({ saved: state.saved + 1 }))
}
