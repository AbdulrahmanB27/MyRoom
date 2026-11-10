import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { addDays, todayKey } from '@/core/utils/dates'
import { createHabitsService } from './services/habits.service'
import { DAY_LOGS_COLLECTION, HABITS_COLLECTION, type DayColor, type DayLog, type Habit } from './schema'

function service() {
  return createHabitsService(createMemoryStorage())
}

/** A service plus raw access, to see what a reorder wrote. */
function withStorage() {
  const storage = createMemoryStorage()
  return { habits: createHabitsService(storage), raw: storage.store<Habit>(HABITS_COLLECTION) }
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

  it('deleting a habit takes its check-ins with it; the days keep their colour and note', async () => {
    const habits = service()
    const read = await habits.createHabit({ name: 'Read' })
    const run = await habits.createHabit({ name: 'Run' })
    const today = todayKey()
    await habits.toggleHabit(read.id, today)
    await habits.toggleHabit(read.id, addDays(today, -1))
    await habits.toggleHabit(run.id, today)
    await habits.setDayColor(today, 'green')
    await habits.setNote(today, 'A good one')
    expect(await habits.countCheckIns(read.id)).toBe(2)

    await habits.deleteHabit(read.id)
    expect(await habits.getHabit(read.id)).toBeUndefined()
    expect(await habits.countCheckIns(read.id)).toBe(0)
    const overview = await habits.getDayOverview(today)
    expect(overview.habits.map((row) => row.habit.name)).toEqual(['Run'])
    expect(overview.doneCount).toBe(1)
    expect(overview.dayLog?.dayColor).toBe('green')
    expect(overview.dayLog?.note).toBe('A good one')
  })
})

describe('your own order', () => {
  const names = (list: Habit[]) => list.map((habit) => habit.name)

  it('lists habits oldest first until one is dragged; new ones go last', async () => {
    const habits = service()
    const run = await habits.createHabit({ name: 'Run' })
    const read = await habits.createHabit({ name: 'Read' })
    const stretch = await habits.createHabit({ name: 'Stretch' })
    expect(names(await habits.listHabits())).toEqual(['Run', 'Read', 'Stretch'])

    await habits.reorderHabits([stretch.id, run.id, read.id])
    await habits.createHabit({ name: 'Journal' })
    expect(names(await habits.listHabits())).toEqual(['Stretch', 'Run', 'Read', 'Journal'])
    // Today's checklist, the calendar and trends read the same order.
    expect((await habits.getDayOverview(todayKey())).habits.map((row) => row.habit.name)).toEqual(
      names(await habits.listHabits()),
    )
  })

  it('writes contiguous places and leaves habits whose place did not change alone', async () => {
    const { habits, raw } = withStorage()
    const a = await habits.createHabit({ name: 'A' })
    const b = await habits.createHabit({ name: 'B' })
    const c = await habits.createHabit({ name: 'C' })
    await habits.reorderHabits([a.id, c.id, b.id])
    expect((await raw.list({ sortBy: 'orderIndex', sortDir: 'asc' })).map((h) => [h.name, h.orderIndex])).toEqual([
      ['A', 0],
      ['C', 1],
      ['B', 2],
    ])

    const before = (await raw.getById(a.id))!.updatedAt
    await habits.reorderHabits([a.id, b.id, c.id])
    expect((await raw.getById(a.id))!.updatedAt).toBe(before)
    expect((await raw.getById(b.id))!.orderIndex).toBe(1)
  })

  it("Today's checklist reorders the active habits; paused and archived ones keep their places", async () => {
    const habits = service()
    const run = await habits.createHabit({ name: 'Run' })
    const paused = await habits.createHabit({ name: 'Paused' })
    const read = await habits.createHabit({ name: 'Read' })
    const shelved = await habits.createHabit({ name: 'Shelved' })
    await habits.updateHabit(paused.id, { active: false })
    await habits.archiveHabit(shelved.id)

    await habits.reorderHabits([read.id, run.id])
    expect(names(await habits.listHabits(true))).toEqual(['Read', 'Paused', 'Run', 'Shelved'])
    // Restored, a habit comes back where it was.
    await habits.restoreHabit(shelved.id)
    expect(names(await habits.listHabits())).toEqual(['Read', 'Paused', 'Run', 'Shelved'])
  })

  it('two quick reorders land in the last one', async () => {
    const habits = service()
    const a = await habits.createHabit({ name: 'A' })
    const b = await habits.createHabit({ name: 'B' })
    const c = await habits.createHabit({ name: 'C' })
    await Promise.all([habits.reorderHabits([b.id, a.id, c.id]), habits.reorderHabits([c.id, b.id, a.id])])
    expect(names(await habits.listHabits())).toEqual(['C', 'B', 'A'])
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

  it('day log merges color and note without clobbering', async () => {
    const habits = service()
    const today = todayKey()
    await habits.setDayColor(today, 'green')
    await habits.setNote(today, 'Good deep-work day.')
    const overview = await habits.getDayOverview(today)
    expect(overview.dayLog?.dayColor).toBe('green')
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

  it('reads a day colour it does not know (an imported one) as unset', async () => {
    const storage = createMemoryStorage()
    const habits = createHabitsService(storage)
    const today = todayKey()
    const [year, month] = today.split('-').map(Number)
    await storage.store<DayLog>(DAY_LOGS_COLLECTION).create({ date: today, dayColor: 'blue' as DayColor, note: 'odd' })
    const cell = (await habits.getMonthData(year, month - 1)).find((c) => c.date === today)!
    expect(cell.dayColor).toBeUndefined()
    expect(cell.hasNote).toBe(true)
    const day = (await habits.getMonthProgress(year, month - 1)).dayColors[Number(today.slice(8)) - 1]
    expect(day).toBeUndefined()
    expect((await habits.getDayOverview(today)).dayLog?.dayColor).toBeUndefined()
    expect((await habits.listNotedDays())[0].dayColor).toBeUndefined()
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
  it('computes completion percentages, streaks, day colors', async () => {
    const habits = service()
    const habit = await habits.createHabit({ name: 'Meditate' })
    const today = todayKey()
    // perfect for the last 3 days
    for (let i = 0; i < 3; i++) await habits.toggleHabit(habit.id, addDays(today, -i))
    await habits.setDayColor(today, 'green')
    await habits.setDayColor(addDays(today, -1), 'green')
    await habits.setDayColor(addDays(today, -2), 'red')

    const trends = await habits.getTrends()
    expect(trends.todayPct).toBe(100)
    expect(trends.last7Pct).toBe(Math.round((3 / 7) * 100))
    expect(trends.perfectStreak).toBe(3)
    expect(trends.greenDays30).toBe(2)
    expect(trends.redDays30).toBe(1)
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

describe('the widget', () => {
  it("lists today's checklist in its order, each habit done or not, with the day's color", async () => {
    const habits = service()
    const run = await habits.createHabit({ name: 'Run' })
    await habits.createHabit({ name: 'Read' })
    const paused = await habits.createHabit({ name: 'Paused' })
    await habits.updateHabit(paused.id, { active: false })
    await habits.toggleHabit(run.id, todayKey())
    await habits.setDayColor(todayKey(), 'green')

    const overview = await habits.getWidgetOverview()
    expect(overview).toMatchObject({ doneCount: 1, totalCount: 2, dayColor: 'green' })
    expect(overview.habits.map(({ name, done }) => [name, done])).toEqual([
      ['Run', true],
      ['Read', false],
    ])
    expect(overview.habits[0]).toMatchObject({ id: run.id, color: run.color })
  })
})

