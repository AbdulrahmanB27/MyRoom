import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { addDays, todayKey } from '@/core/utils/dates'
import { habitsReminders, openHabitsLine } from './reminders'
import { createHabitsService } from './services/habits.service'

describe("the evening's line about habits", () => {
  it('names the last one, counts more, and says nothing once all are ticked', () => {
    expect(openHabitsLine([], 3)).toBeUndefined()
    expect(openHabitsLine([], 0)).toBeUndefined()
    expect(openHabitsLine(['Read'], 3)).toBe('One habit left today: Read')
    expect(openHabitsLine(['Read', 'Run'], 3)).toBe('2 of 3 habits still open today')
    expect(openHabitsLine(['Read', 'Run', 'Stretch'], 3)).toBe('None of today’s 3 habits ticked off yet')
  })
})

describe('what Habits reminds about', () => {
  it('nudges about today only, while something is still open', async () => {
    const storage = createMemoryStorage()
    const habits = createHabitsService(storage)
    const today = todayKey()
    const days = [today, addDays(today, 1)]
    expect(await habitsReminders.plan(storage, days)).toEqual([])

    const read = await habits.createHabit({ name: 'Read' })
    const run = await habits.createHabit({ name: 'Run' })
    expect(await habitsReminders.plan(storage, days)).toEqual([
      { kind: 'open', when: 'evening', day: today, text: 'None of today’s 2 habits ticked off yet' },
    ])
    await habits.toggleHabit(read.id, today)
    expect(await habitsReminders.plan(storage, days)).toEqual([
      { kind: 'open', when: 'evening', day: today, text: 'One habit left today: Run' },
    ])
    await habits.toggleHabit(run.id, today)
    expect(await habitsReminders.plan(storage, days)).toEqual([])
  })
})
