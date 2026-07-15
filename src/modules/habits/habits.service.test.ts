import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { addDays, todayKey } from '@/core/utils/dates'
import { createHabitsService } from './services/habits.service'
import { sleepMinutes } from './utils/time'

function service() {
  return createHabitsService(createMemoryStorage())
}

describe('habit management', () => {
  it('creates active daily habits with defaults', async () => {
    const habits = service()
    const habit = await habits.createHabit({ name: '  Morning run  ' })
    expect(habit.name).toBe('Morning run')
    expect(habit.active).toBe(true)
    expect(habit.frequency).toBe('daily')
    expect(habit.color).toBeTruthy()
  })

  it('rejects unnamed habits', async () => {
    await expect(service().createHabit({ name: ' ' })).rejects.toThrow('needs a name')
  })

  it('archived habits leave the active roster', async () => {
    const habits = service()
    const habit = await habits.createHabit({ name: 'Read' })
    await habits.archiveHabit(habit.id)
    const overview = await habits.getDayOverview(todayKey())
    expect(overview.totalCount).toBe(0)
    await habits.restoreHabit(habit.id)
    expect((await habits.getDayOverview(todayKey())).totalCount).toBe(1)
  })
})

describe('daily logging', () => {
  it('toggle logs and unlogs a habit for a date', async () => {
    const habits = service()
    const habit = await habits.createHabit({ name: 'Stretch' })
    const today = todayKey()
    expect(await habits.toggleHabit(habit.id, today)).toBe(true)
    let overview = await habits.getDayOverview(today)
    expect(overview.doneCount).toBe(1)
    expect(await habits.toggleHabit(habit.id, today)).toBe(false)
    overview = await habits.getDayOverview(today)
    expect(overview.doneCount).toBe(0)
  })

  it('day log merges color, sleep, and note without clobbering', async () => {
    const habits = service()
    const today = todayKey()
    await habits.setDayColor(today, 'green')
    await habits.setSleep(today, { sleepStart: '23:30', sleepEnd: '07:00', sleepQuality: 4 })
    await habits.setNote(today, 'Good deep-work day.')
    const overview = await habits.getDayOverview(today)
    expect(overview.dayLog?.dayColor).toBe('green')
    expect(overview.dayLog?.sleepStart).toBe('23:30')
    expect(overview.dayLog?.note).toBe('Good deep-work day.')
    await habits.setDayColor(today, undefined)
    expect((await habits.getDayOverview(today)).dayLog?.dayColor).toBeUndefined()
  })

  it('the notes timeline lists only noted days, newest first', async () => {
    const habits = service()
    const today = todayKey()
    await habits.setNote(addDays(today, -3), 'Older note.')
    await habits.setNote(today, 'Fresh note.')
    await habits.setDayColor(addDays(today, -1), 'green') // day log without a note
    await habits.setNote(addDays(today, -2), '   ') // whitespace never counts
    const noted = await habits.listNotedDays()
    expect(noted.map((log) => log.date)).toEqual([today, addDays(today, -3)])
  })
})

describe('calendar month data', () => {
  it('maps entries, colors, notes onto month cells', async () => {
    const habits = service()
    const habit = await habits.createHabit({ name: 'Write' })
    const today = todayKey()
    const [year, month] = today.split('-').map(Number)
    await habits.toggleHabit(habit.id, today)
    await habits.setDayColor(today, 'red')
    await habits.setNote(today, 'note')
    const cells = await habits.getMonthData(year, month - 1)
    const cell = cells.find((c) => c.date === today)!
    expect(cell.doneCount).toBe(1)
    expect(cell.totalCount).toBe(1)
    expect(cell.dayColor).toBe('red')
    expect(cell.hasNote).toBe(true)
    expect(cells.length).toBe(new Date(year, month, 0).getDate())
  })

  it('focused habit view marks that habit only', async () => {
    const habits = service()
    const run = await habits.createHabit({ name: 'Run' })
    const read = await habits.createHabit({ name: 'Read' })
    const today = todayKey()
    await habits.toggleHabit(read.id, today)
    const [year, month] = today.split('-').map(Number)
    const cells = await habits.getMonthData(year, month - 1, run.id)
    expect(cells.find((c) => c.date === today)!.focusedDone).toBe(false)
    const cells2 = await habits.getMonthData(year, month - 1, read.id)
    expect(cells2.find((c) => c.date === today)!.focusedDone).toBe(true)
  })

  it('month progress: grid, daily percentages, goal/completed/left', async () => {
    const habits = service()
    const run = await habits.createHabit({ name: 'Run' })
    const read = await habits.createHabit({ name: 'Read' })
    // Fixed month far from today so entries land deterministically.
    await habits.toggleHabit(run.id, '2026-03-01')
    await habits.toggleHabit(read.id, '2026-03-01')
    await habits.toggleHabit(run.id, '2026-03-02')
    const progress = await habits.getMonthProgress(2026, 2)
    expect(progress.daysInMonth).toBe(31)
    expect(progress.goal).toBe(62)
    expect(progress.completed).toBe(3)
    expect(progress.left).toBe(59)
    expect(progress.pct).toBe(5)
    expect(progress.dailyPct[0]).toBe(100)
    expect(progress.dailyPct[1]).toBe(50)
    expect(progress.dailyPct[2]).toBe(0)
    const runRow = progress.habits.find((row) => row.habit.id === run.id)!
    expect(runRow.doneByDay.slice(0, 3)).toEqual([true, true, false])
    expect(runRow.doneCount).toBe(2)
    expect(runRow.pct).toBe(6)
  })

  it('month progress is empty-safe with no habits', async () => {
    const progress = await service().getMonthProgress(2026, 2)
    expect(progress.goal).toBe(0)
    expect(progress.pct).toBe(0)
    expect(progress.dailyPct.every((pct) => pct === 0)).toBe(true)
  })
})

describe('trends', () => {
  it('computes completion percentages, streaks, day colors, sleep average', async () => {
    const habits = service()
    const habit = await habits.createHabit({ name: 'Meditate' })
    const today = todayKey()
    // perfect for the last 3 days
    for (let i = 0; i < 3; i++) await habits.toggleHabit(habit.id, addDays(today, -i))
    await habits.setDayColor(today, 'green')
    await habits.setDayColor(addDays(today, -1), 'green')
    await habits.setDayColor(addDays(today, -2), 'red')
    await habits.setSleep(today, { sleepStart: '23:00', sleepEnd: '07:00' })
    await habits.setSleep(addDays(today, -1), { sleepStart: '01:00', sleepEnd: '08:00' })

    const trends = await habits.getTrends()
    expect(trends.todayPct).toBe(100)
    expect(trends.last7Pct).toBe(Math.round((3 / 7) * 100))
    expect(trends.perfectStreak).toBe(3)
    expect(trends.greenDays30).toBe(2)
    expect(trends.redDays30).toBe(1)
    // (8h + 7h) / 2 = 7.5h
    expect(trends.avgSleepMinutes).toBe(450)
    expect(trends.perHabit30[0].pct).toBe(10)
  })

  it('keeps a streak alive when today is not finished yet', async () => {
    const habits = service()
    const habit = await habits.createHabit({ name: 'Journal' })
    const today = todayKey()
    await habits.toggleHabit(habit.id, addDays(today, -1))
    await habits.toggleHabit(habit.id, addDays(today, -2))
    const trends = await habits.getTrends()
    expect(trends.perfectStreak).toBe(2)
    expect(trends.todayPct).toBe(0)
  })

  it('reports undefined percentages with no habits', async () => {
    const trends = await service().getTrends()
    expect(trends.todayPct).toBeUndefined()
    expect(trends.perfectStreak).toBe(0)
  })
})

describe('sleep math', () => {
  it('handles overnight and same-day ranges and bad input', () => {
    expect(sleepMinutes('23:30', '07:00')).toBe(450)
    expect(sleepMinutes('01:00', '09:00')).toBe(480)
    expect(sleepMinutes('22:00', '22:00')).toBe(0)
    expect(sleepMinutes('25:00', '07:00')).toBeUndefined()
    expect(sleepMinutes('nope', '07:00')).toBeUndefined()
  })
})
