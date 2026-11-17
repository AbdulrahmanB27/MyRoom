import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { addDays, todayKey } from '@/core/utils/dates'
import { dayLoadLine, tasksReminders } from './reminders'
import { createTasksService } from './services/tasks.service'

describe("the morning's line about tasks", () => {
  it('names one task and counts more, saying how many are late', () => {
    expect(dayLoadLine([], 0)).toBeUndefined()
    expect(dayLoadLine(['Call the bank'], 0)).toBe('1 task to do today: Call the bank')
    expect(dayLoadLine(['Call the bank'], 1)).toBe('1 overdue task: Call the bank')
    expect(dayLoadLine(['a', 'b', 'c'], 0)).toBe('3 tasks to do today')
    expect(dayLoadLine(['a', 'b', 'c'], 2)).toBe('3 tasks to do today, 2 overdue')
  })
})

describe('what Tasks reminds about', () => {
  it("reads each day by the Today tab's rule, as the tasks stand now", async () => {
    const storage = createMemoryStorage()
    const tasks = createTasksService(storage)
    const today = todayKey()
    const tomorrow = addDays(today, 1)
    await tasks.captureTask({ title: 'Call the bank' })
    await tasks.captureTask({ title: 'Renew passport', when: 'later', dueDate: tomorrow })
    await tasks.captureTask({ title: 'Someday', when: 'later' })
    const done = await tasks.captureTask({ title: 'Done already' })
    await tasks.toggleComplete(done.id)
    const shelved = await tasks.captureTask({ title: 'Shelved' })
    await tasks.archiveTask(shelved.id)

    expect(await tasks.getDayLoad(today)).toEqual({ titles: ['Call the bank'], overdue: 0 })
    // Tomorrow the passport arrives on Today, and what was dated today is a day late.
    expect(await tasks.getDayLoad(tomorrow)).toEqual({ titles: ['Call the bank', 'Renew passport'], overdue: 1 })

    expect(await tasksReminders.plan(storage, [today, tomorrow])).toEqual([
      { kind: 'due', when: 'morning', day: today, text: '1 task to do today: Call the bank' },
      { kind: 'due', when: 'morning', day: tomorrow, text: '2 tasks to do today, 1 overdue' },
    ])
  })

  it('says nothing on a day with nothing on Today', async () => {
    const storage = createMemoryStorage()
    await createTasksService(storage).captureTask({ title: 'Someday', when: 'later' })
    expect(await tasksReminders.plan(storage, [todayKey()])).toEqual([])
  })
})
