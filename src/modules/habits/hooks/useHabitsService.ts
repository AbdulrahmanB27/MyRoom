import { useMemo } from 'react'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { createHabitsService, type HabitsInsight } from '../services/habits.service'
import { habitsSettingsDefaults, type HabitsSettings } from '../settings'

export function useHabitsService() {
  const storage = useStorage()
  return useMemo(() => createHabitsService(storage), [storage])
}

/**
 * Changes with every data change on the change feed — another window's
 * write, or one made in a column standing beside this one (a habit ticked
 * in Today, shown in the Calendar beside it; core/storage/changeFeed): a
 * dependency for reads, which re-read with keepPrevious so a view follows in place.
 */
export function useHabitsRevision(): number {
  return useRemoteChanges((state) => state.data)
}

/** The week-start setting as the charts take it: 1 Monday, 0 Sunday. */
export function useWeekStartsOn(): 0 | 1 {
  const prefs = useModuleSettings<HabitsSettings>('habits', habitsSettingsDefaults)
  return prefs?.weekStartsOn === 'sunday' ? 0 : 1
}

/**
 * The insight's numbers over the last `weeks` weeks, read through the
 * module's service: again whenever the hub refreshes its cards, and in
 * place whenever data changes (a habit ticked beside it, another window).
 */
export function useHabitsInsight(weeks: number): HabitsInsight | undefined {
  const service = useHabitsService()
  const weekStartsOn = useWeekStartsOn()
  const revision = useHabitsRevision()
  return useWidgetValue(() => service.getInsight({ weekStartsOn, weeks }), [service, weekStartsOn, weeks, revision])
}
