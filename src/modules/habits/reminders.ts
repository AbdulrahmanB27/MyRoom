import type { RemindersDefinition } from '@/core/types'
import { createHabitsService } from './services/habits.service'

/**
 * The evening's nudge: what is still unticked of a day's `total` habits.
 * One left is named. A day all ticked — or with no habits at all — says
 * nothing.
 */
export function openHabitsLine(open: string[], total: number): string | undefined {
  if (open.length === 0) return undefined
  if (open.length === 1) return `One habit left today: ${open[0]}`
  return open.length === total
    ? `None of today’s ${total} habits ticked off yet`
    : `${open.length} of ${total} habits still open today`
}

/**
 * Habits nudges once, in the evening, and only about today: tomorrow's
 * habits are all open until tomorrow, so a nudge planned for it now would
 * say nothing true.
 */
export const habitsReminders: RemindersDefinition = {
  kinds: [{ id: 'open', label: 'Habits still open, in the evening' }],
  async plan(storage, days) {
    const [today] = days
    if (!today) return []
    const overview = await createHabitsService(storage).getDayOverview(today)
    const open = overview.habits.filter((row) => !row.done).map((row) => row.habit.name)
    const text = openHabitsLine(open, overview.totalCount)
    return text ? [{ kind: 'open', when: 'evening', day: today, text }] : []
  },
}
