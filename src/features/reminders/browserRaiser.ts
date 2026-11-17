import { dueReminders, type PlannedReminder } from './plan'

/**
 * Raising reminders from the page itself, with the browser's own
 * notifications — where no desktop app does it. They can only come while
 * MyRoom is open in a tab: there is no push server (V1 is local-first).
 * Several tabs of one browser raise each once: one tab holds a lock and
 * is the raiser, and what was raised is written down for the others.
 */

/** What this browser lets a page do: 'unsupported' where it has no notifications for this address (plain http off localhost). */
export type BrowserPermission = NotificationPermission | 'unsupported'

export function browserPermission(): BrowserPermission {
  return typeof Notification === 'undefined' || !window.isSecureContext ? 'unsupported' : Notification.permission
}

/** Ask the person (from a click: browsers ignore it otherwise). */
export async function askBrowserPermission(): Promise<BrowserPermission> {
  if (browserPermission() === 'unsupported') return 'unsupported'
  try {
    return await Notification.requestPermission()
  } catch {
    return browserPermission()
  }
}

/** Where this browser writes down what it has raised, by id, with when. */
const RAISED_KEY = 'myroom.reminders.raised'
/** How long a raised id is remembered: past any reminder's last moment. */
const REMEMBER_MS = 4 * 24 * 60 * 60_000

/** What was raised, as stored — whatever was stored — without what is too old to matter. */
export function readRaised(raw: string | null, now: number): Record<string, number> {
  try {
    const stored = JSON.parse(raw ?? '{}') as unknown
    if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {}
    return Object.fromEntries(
      Object.entries(stored).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && now - entry[1] < REMEMBER_MS),
    )
  } catch {
    return {}
  }
}

function loadRaised(now: number): Record<string, number> {
  try {
    return readRaised(localStorage.getItem(RAISED_KEY), now)
  } catch {
    return {}
  }
}

function show(reminder: Pick<PlannedReminder, 'id' | 'title' | 'body' | 'path'>): void {
  const notification = new Notification(reminder.title, {
    body: reminder.body,
    // The same reminder from another tab replaces this one instead of stacking.
    tag: reminder.id,
    icon: new URL('icons/icon-192.png', document.baseURI).href,
  })
  notification.onclick = () => {
    window.focus()
    window.location.hash = reminder.path
    notification.close()
  }
}

/** Raise what is due of `plan` and was never raised here; a no-op without permission. */
export function raiseDue(plan: PlannedReminder[], now: number): void {
  if (browserPermission() !== 'granted') return
  // Read again each time: another tab may have raised some a moment ago.
  const raised = loadRaised(now)
  const due = dueReminders(plan, now, new Set(Object.keys(raised)))
  if (due.length === 0) return
  for (const reminder of due) raised[reminder.id] = now
  try {
    localStorage.setItem(RAISED_KEY, JSON.stringify(raised))
  } catch {
    // Storage blocked: the tag still keeps one tab's from doubling another's.
  }
  for (const reminder of due) show(reminder)
}

/** One notification now, to see what they look like (Settings → Reminders). */
export function raiseTest(): void {
  if (browserPermission() !== 'granted') return
  show({ id: `test:${Date.now()}`, title: 'MyRoom', body: 'This is what a reminder looks like.', path: window.location.hash.slice(1) || '/' })
}

/** Whether this tab is this browser's raising one, has asked to be, or has not yet. */
let raising: 'no' | 'asked' | 'yes' = 'no'
const waiting = new Set<() => void>()

/**
 * Hear when this tab is this browser's one raising tab: at once if it
 * already is, else once it holds the lock — straight away when no other
 * tab does, or when the one that did has closed. The lock is asked for
 * once and held for the page's life: the hub's shells come and go as the
 * person moves between them, each with a planner of its own, and a second
 * request would wait for ever behind the page's own first. Without Web
 * Locks every tab raises, and the raised list and the tags keep them from
 * doubling. Returns how to stop listening.
 */
export function whenRaiser(onRaiser: () => void): () => void {
  if (raising === 'yes') {
    onRaiser()
    return () => undefined
  }
  waiting.add(onRaiser)
  if (raising === 'no') {
    raising = 'asked'
    const become = () => {
      raising = 'yes'
      for (const heard of waiting) heard()
      waiting.clear()
    }
    if (typeof navigator === 'undefined' || !('locks' in navigator)) {
      become()
    } else {
      void navigator.locks.request('myroom.reminders', () => {
        become()
        return new Promise<void>(() => {})
      })
    }
  }
  return () => {
    waiting.delete(onRaiser)
  }
}
