import { useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { todayKey } from '@/core/utils/dates'
import { createCalendarService, type CalendarInsight } from '../services/calendar.service'
import { calendarSettingsDefaults, type CalendarSettings, type WeekStart } from '../settings'

export function useCalendarService() {
  const storage = useStorage()
  return useMemo(() => createCalendarService(storage), [storage])
}

/** Where the owner's weeks start ("Week starts on"): the month grid's first column, every date picker's too. */
export function useWeekStart(): WeekStart {
  const prefs = useModuleSettings<CalendarSettings>('calendar', calendarSettingsDefaults)
  return prefs?.weekStartsOn ?? calendarSettingsDefaults.weekStartsOn
}

/**
 * Bumps when data changed where a view wouldn't see it coming — another
 * window's write, or a toast's Undo pressed after the view that offered it
 * was left (core/storage/changeFeed): a list keyed on it reads again.
 */
export function useDataRevision(): number {
  return useRemoteChanges((state) => state.data)
}

/**
 * The dashboard insight's numbers, read through the module's own service;
 * again whenever the hub refreshes its cards, data changes, or `also` does
 * (the full view's own refresh).
 */
export function useCalendarInsight(also?: unknown): CalendarInsight | undefined {
  const service = useCalendarService()
  const revision = useDataRevision()
  return useWidgetValue(() => service.getInsight(), [service, revision, also])
}

/** The same, as the shared DateField counts it: 1 for Monday, 0 for Sunday. */
export const weekStartIndex = (weekStartsOn: WeekStart): 0 | 1 => (weekStartsOn === 'sunday' ? 0 : 1)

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
