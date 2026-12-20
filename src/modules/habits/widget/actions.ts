import { todayKey } from '@/core/utils/dates'
import type { HabitsService, HabitsWidgetOverview } from '../services/habits.service'

/** A stale pill must never undo another window's check-in or write to a different day. */
export async function toggleWidgetHabit(service: HabitsService, date: string, shown: HabitsWidgetOverview['habits'][number]) {
  if (date !== todayKey()) return
  const { habits } = await service.getDayOverview(date)
  const row = habits.find(({ habit }) => habit.id === shown.id)
  if (!row || row.habit.name !== shown.name || row.done !== shown.done || date !== todayKey()) return
  return service.toggleHabit(shown.id, date)
}
