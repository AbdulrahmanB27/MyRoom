import type { ModuleReminder, RemindersDefinition } from '@/core/types'
import { createTasksService } from './services/tasks.service'

/**
 * The morning's line about a day's tasks, in the words the room's planner
 * uses ('5 to do today'): one task is named, more are counted. Nothing on
 * Today, nothing said.
 */
export function dayLoadLine(titles: string[], overdue: number): string | undefined {
  if (titles.length === 0) return undefined
  if (titles.length === 1) return `${overdue > 0 ? '1 overdue task' : '1 task to do today'}: ${titles[0]}`
  return `${titles.length} tasks to do today${overdue > 0 ? `, ${overdue} overdue` : ''}`
}

/** Tasks reminds once a day: what is on Today, and how much of it is late. */
export const tasksReminders: RemindersDefinition = {
  kinds: [{ id: 'due', label: 'Tasks to do today and overdue, in the morning' }],
  async plan(storage, days) {
    const service = createTasksService(storage)
    const reminders: ModuleReminder[] = []
    for (const day of days) {
      const { titles, overdue } = await service.getDayLoad(day)
      const text = dayLoadLine(titles, overdue)
      if (text) reminders.push({ kind: 'due', when: 'morning', day, text })
    }
    return reminders
  },
}
