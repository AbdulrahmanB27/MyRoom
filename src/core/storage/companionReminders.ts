import * as api from '@/adapters/companion/companionApi'
import { getCompanionAuth, getCompanionUrl } from './companionDetect'

/**
 * Reminders raised by the desktop app on this PC (docs/COMPANION.md →
 * "Reminders"): the companion this boot connected to, asked as this PC.
 * A device that reached a companion over the network has no part in
 * them — each device reminds for itself, and the app answers 403 to
 * anyone but its own PC.
 */
export type { ReminderEntry, RemindersState } from '@/adapters/companion/companionApi'

const base = () => (getCompanionAuth() === 'local' ? getCompanionUrl() : undefined)

// A companion that raises none will not start to while this page lives (an
// update of the app reloads the page): asked once, not at every plan.
let raisesNone = false

/** This PC's reminders as its desktop app has them; undefined when no desktop app here raises any. */
export async function getHostReminders(): Promise<api.RemindersState | undefined> {
  const url = base()
  if (url === undefined || raisesNone) return undefined
  const state = await api.getReminders(url)
  raisesNone = state === undefined
  return state
}

export const saveHostReminderPrefs = (prefs: object) => api.saveReminderPrefs(base() ?? '', prefs)

export const putHostReminderPlan = (plan: { rev: number; entries: api.ReminderEntry[] }) =>
  api.putReminderPlan(base() ?? '', plan)

export const testHostReminder = () => api.testReminder(base() ?? '')
