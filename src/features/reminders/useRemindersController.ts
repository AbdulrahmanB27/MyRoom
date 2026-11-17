import { useEffect, useRef } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { putHostReminderPlan } from '@/core/storage/companionReminders'
import { dateKey } from '@/core/utils/dates'
import type { StorageInterface } from '@/core/types'
import { browserPermission, raiseDue, whenRaiser } from './browserRaiser'
import { buildPlan } from './buildPlan'
import type { PlannedReminder } from './plan'
import { REMINDERS_CHANGED_KEY, loadReminders, useReminders, type Raiser } from './remindersStore'

/** Bursts of writes (a drag renumbering a list, typing in another window) settle into one plan. */
const SETTLE_MS = 1500
/** How often a page keeps time: a browser raising for itself plans and looks for what is due, any page for a new day. */
const TICK_MS = 30_000

/**
 * The page's part in reminders (docs/COMPANION.md → "Reminders"): it
 * plans. With the desktop app on this PC the plan is handed to the app,
 * which raises each notification at its moment whether this page is
 * awake, frozen behind a window or gone. Without it, this page raises
 * them itself while it is open.
 *
 * A plan is made at once, and again when the data or the settings change
 * (here or in another window), when the page comes back into view, and
 * when the day turns. Every plan asks first who raises and what the
 * choice is, so nothing is planned against a choice since changed.
 */
function startPlanner(storage: StorageInterface) {
  let stopped = false
  let settle: ReturnType<typeof setTimeout> | undefined
  let running = false
  let again = false
  // Who raises, as last answered; undefined while the desktop app couldn't be asked.
  let mode: Raiser | undefined
  let plannedOn = ''
  // A browser raising for itself: what it last planned, and whether this tab is the one that raises.
  let plan: PlannedReminder[] = []
  let raiser = false

  async function replan(): Promise<void> {
    if (running) {
      again = true
      return
    }
    running = true
    try {
      do {
        again = false
        const now = Date.now()
        const loaded = await loadReminders()
        if (stopped) return
        if (loaded.raiser === 'app') {
          // The app keeps no plan while reminders are off, and asks for none.
          if (loaded.prefs.on && loaded.rev !== undefined) {
            const entries = await buildPlan(storage, loaded.prefs, now)
            if (stopped) return
            await putHostReminderPlan({ rev: loaded.rev, entries })
          }
        } else {
          // Only the tab that raises reads the data, and only when the browser lets it raise.
          const raises = raiser && browserPermission() === 'granted'
          plan = raises ? await buildPlan(storage, loaded.prefs, now) : []
          if (stopped) return
          raiseDue(plan, Date.now())
        }
        mode = loaded.raiser
        plannedOn = dateKey(new Date(now))
      } while (again && !stopped)
    } catch (error) {
      // The desktop app restarting, a read that failed: the next change, tick or wake plans again.
      mode = undefined
      console.warn('MyRoom: reminders not planned this time —', error)
    } finally {
      running = false
    }
  }

  const soon = () => {
    clearTimeout(settle)
    settle = setTimeout(() => void replan(), SETTLE_MS)
  }
  const tick = setInterval(() => {
    // A browser raising for itself keeps the time and hears of no write: it plans afresh each
    // tick (its own storage, read in a moment) and raises what has come due. With the desktop
    // app, a page only starts the new day's plan — and asks again if the app wasn't there.
    if (mode === 'browser') {
      if (raiser) void replan()
    } else if (mode === undefined || dateKey(new Date()) !== plannedOn) {
      soon()
    }
  }, TICK_MS)
  const wake = () => {
    if (document.visibilityState === 'visible') soon()
  }
  const follow = (event: StorageEvent) => {
    if (event.key === REMINDERS_CHANGED_KEY) soon()
  }
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('storage', follow)
  const unhear = whenRaiser(() => {
    raiser = true
    if (!stopped) soon()
  })
  void replan()

  return {
    soon,
    stop() {
      stopped = true
      unhear()
      clearTimeout(settle)
      clearInterval(tick)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('storage', follow)
    },
  }
}

/** Plans this page's reminders for as long as it is mounted (each hub shell mounts one: RemindersHost). */
export function useRemindersController(): void {
  const storage = useStorage()
  const planner = useRef<ReturnType<typeof startPlanner> | null>(null)
  // Another window's writes, this window's own, settings saved anywhere (module order, hidden
  // modules) — and the reminders choice saved here, in Settings.
  const data = useRemoteChanges((state) => `${state.data}:${state.written}:${state.settings}`)
  const saved = useReminders((state) => state.saved)
  const changes = `${data}:${saved}`

  useEffect(() => {
    const started = startPlanner(storage)
    planner.current = started
    return () => {
      started.stop()
      planner.current = null
    }
  }, [storage])

  const seen = useRef(changes)
  useEffect(() => {
    if (seen.current === changes) return
    seen.current = changes
    planner.current?.soon()
  }, [changes])
}
