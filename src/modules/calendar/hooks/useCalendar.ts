import { useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { todayKey } from '@/core/utils/dates'
import { createCalendarService } from '../services/calendar.service'

export function useCalendarService() {
  const storage = useStorage()
  return useMemo(() => createCalendarService(storage), [storage])
}

/**
 * Where an event editor goes back to: the view that opened it (the month
 * at that day, Upcoming, Countdowns), carried in the navigation state —
 * else the module's home.
 */
export function useBackTo(base: string): string {
  const { state } = useLocation()
  const back = (state as { back?: unknown } | null)?.back
  return typeof back === 'string' && back.startsWith(base) ? back : base
}

/**
 * The navigation state for going `back`: the module's home is the month,
 * asked for as the home — otherwise "Opens on" would send the owner to
 * another tab instead of the month they came from.
 */
export function backState(base: string, back: string) {
  return back === base ? HOME_STATE : undefined
}

/**
 * The same, as a plain address for a back link that carries no state (the
 * DetailToolbar's): the module's home is this month with today open, so it
 * links to today's day — the same month, never "Opens on"'s other tab.
 */
export function backLink(base: string, back: string): string {
  return back === base ? `${base}/day/${todayKey()}` : back
}
