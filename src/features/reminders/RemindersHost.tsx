import { useRemindersController } from './useRemindersController'

/** Keeps this page's reminders planned; each hub shell mounts one. Draws nothing. */
export function RemindersHost() {
  useRemindersController()
  return null
}

/**
 * The page the desktop app opens, unseen, when the data changed and no
 * page of this PC was awake to plan again (a phone, another PC or an AI
 * agent wrote; the wallpaper frozen behind a window): it plans once and
 * the app closes it. Opened by hand it only says what it is.
 */
export function RemindersRefresh() {
  useRemindersController()
  return <p className="p-6 text-sm text-ink-soft">MyRoom plans its reminders here. There is nothing to see.</p>
}
