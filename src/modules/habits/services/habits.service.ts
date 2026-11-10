import { inTurn } from '@/core/storage/writeQueue'
import { addDays, todayKey } from '@/core/utils/dates'
import { byManualOrder, reorderPlan } from '@/core/utils/manualOrder'
import type { StorageInterface } from '@/core/types'
import { createHabitsRepository } from '../storage/habits.repository'
import { DAY_COLOR_LABEL, HABIT_COLORS, HABITS_COLLECTION, type DayColor, type DayLog, type Habit } from '../schema'

export interface DayOverview {
  date: string
  habits: { habit: Habit; done: boolean }[]
  doneCount: number
  totalCount: number
  dayLog?: DayLog
}

export interface CalendarDay {
  date: string
  dayColor?: DayColor
  doneCount: number
  totalCount: number
  hasNote: boolean
  /** Set when the calendar is focused on one habit. */
  focusedDone?: boolean
}

export interface TrendsSummary {
  todayPct: number | undefined
  last7Pct: number | undefined
  last30Pct: number | undefined
  perfectStreak: number
  greenDays30: number
  redDays30: number
  perHabit30: { habit: Habit; pct: number }[]
}

export interface MonthHabitProgress {
  habit: Habit
  /** Index 0 = the 1st of the month. */
  doneByDay: boolean[]
  doneCount: number
  pct: number
}

export interface MonthProgress {
  daysInMonth: number
  /** Whole-roster completion per day of month, 0–100. */
  dailyPct: number[]
  /** Day quality per day of month — tints the daily bars. */
  dayColors: (DayColor | undefined)[]
  /** Seven-day chunks from the 1st (the tracker-wall "week 1…5"). */
  weeks: { label: string; pct: number }[]
  habits: MonthHabitProgress[]
  /** Active habits × days in month — every possible check. */
  goal: number
  completed: number
  left: number
  pct: number
}

export interface HabitsWidgetOverview {
  doneCount: number
  totalCount: number
  dayColor?: DayColor
  /** Today's checklist, in its order: each habit and whether it is done. */
  habits: { id: string; name: string; color: string; done: boolean }[]
}

function pct(done: number, total: number): number | undefined {
  return total === 0 ? undefined : Math.round((done / total) * 100)
}

/** The person's own order; habits never dragged follow it, oldest first (the order before there was one). */
const habitOrder = byManualOrder<Habit>((a, b) => a.createdAt.localeCompare(b.createdAt))

/**
 * Day logs leave the service with a colour this build knows, or none: an
 * unknown one (a hand-edited import, a newer build's) would break every view
 * that labels or tints it, so it reads as unset — as Calendar reads an
 * unknown repeat rule as none.
 */
function knownColor(log: DayLog): DayLog {
  const known = log.dayColor === undefined || Object.hasOwn(DAY_COLOR_LABEL, log.dayColor)
  return known ? log : { ...log, dayColor: undefined }
}

/**
 * Habits business logic: binary-first logging, day overviews, calendar
 * months, trend summaries. Input light, output rich.
 */
export function createHabitsService(storage: StorageInterface) {
  const repository = createHabitsRepository(storage)

  async function dayLogsInRange(from: string, to: string): Promise<DayLog[]> {
    return (await repository.listDayLogsInRange(from, to)).map(knownColor)
  }

  /** Every list of habits — Today's checklist, Manage, the calendar, trends — is in this order. */
  async function listHabits(includeArchived = false): Promise<Habit[]> {
    return (await repository.listHabits(includeArchived)).sort(habitOrder)
  }

  async function activeHabits(): Promise<Habit[]> {
    return (await listHabits(false)).filter((habit) => habit.active)
  }

  async function upsertDayLog(date: string, patch: Partial<Omit<DayLog, 'id' | 'userId' | 'createdAt' | 'date'>>) {
    const existing = await repository.getDayLog(date)
    if (existing) return repository.updateDayLog(existing.id, patch)
    return repository.createDayLog({ date, ...patch })
  }

  return {
    listHabits,
    getHabit: repository.getHabit,

    async createHabit(input: { name: string; category?: string; color?: string }): Promise<Habit> {
      const name = input.name.trim()
      if (!name) throw new Error('a habit needs a name')
      return repository.createHabit({
        name,
        category: input.category?.trim() ?? '',
        frequency: 'daily',
        active: true,
        color: input.color ?? HABIT_COLORS[0],
      })
    },
    async updateHabit(id: string, patch: Partial<Pick<Habit, 'name' | 'category' | 'active' | 'color'>>) {
      if (patch.name !== undefined) {
        const name = patch.name.trim()
        if (!name) throw new Error('a habit needs a name')
        patch = { ...patch, name }
      }
      return repository.updateHabit(id, patch)
    },
    archiveHabit: (id: string) => repository.archiveHabit(id, true),
    restoreHabit: (id: string) => repository.archiveHabit(id, false),

    /** How many days a habit was ticked: what deleting it would take with it. */
    async countCheckIns(id: string): Promise<number> {
      return (await repository.listEntriesOfHabit(id)).length
    },
    /**
     * Permanent: the habit and its check-ins. The days themselves — their
     * colour and note — belong to no habit and stay. Archive is the way to
     * set a habit aside and keep its history. The UI asks first.
     */
    async deleteHabit(id: string): Promise<void> {
      const entries = await repository.listEntriesOfHabit(id)
      await Promise.all(entries.map((entry) => repository.deleteEntry(entry.id)))
      await repository.deleteHabit(id)
    },

    /**
     * Drag to reorder: `ids` in their new order — all of a list or part of
     * it (Today's checklist leaves paused habits out, and they keep their
     * places). Archived habits hold places too, so one restored comes back
     * where it was.
     */
    async reorderHabits(ids: string[]): Promise<void> {
      await inTurn(storage, HABITS_COLLECTION, async () => {
        const plan = reorderPlan(await listHabits(true), ids)
        await Promise.all(plan.map(({ id, orderIndex }) => repository.updateHabit(id, { orderIndex })))
      })
    },

    /** Binary toggle: logged ↔ not logged. Returns the new done state. */
    async toggleHabit(habitId: string, date: string): Promise<boolean> {
      const existing = await repository.findEntry(habitId, date)
      if (existing) {
        await repository.deleteEntry(existing.id)
        return false
      }
      await repository.createEntry(habitId, date)
      return true
    },

    async getDayOverview(date: string): Promise<DayOverview> {
      const [habits, entries, dayLog] = await Promise.all([
        activeHabits(),
        repository.listEntriesByDate(date),
        repository.getDayLog(date).then((log) => log && knownColor(log)),
      ])
      const doneIds = new Set(entries.map((entry) => entry.habitId))
      const rows = habits.map((habit) => ({ habit, done: doneIds.has(habit.id) }))
      return {
        date,
        habits: rows,
        doneCount: rows.filter((row) => row.done).length,
        totalCount: rows.length,
        dayLog,
      }
    },

    /** Every day that carries a note, newest first — the notes timeline. */
    async listNotedDays(): Promise<DayLog[]> {
      return (await repository.listDayLogs())
        .map(knownColor)
        .filter((log) => log.note?.trim())
        .sort((a, b) => b.date.localeCompare(a.date))
    },

    setDayColor: (date: string, dayColor?: DayColor) => upsertDayLog(date, { dayColor }),
    setNote: (date: string, note: string) => upsertDayLog(date, { note }),

    /**
     * One month of calendar cells. When habitId is given, cells also
     * carry that habit's own done state (the focused view).
     */
    async getMonthData(year: number, month: number, habitId?: string): Promise<CalendarDay[]> {
      const first = `${year}-${String(month + 1).padStart(2, '0')}-01`
      const daysInMonth = new Date(year, month + 1, 0).getDate()
      const last = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`
      const [habits, entries, logs] = await Promise.all([
        activeHabits(),
        repository.listEntriesInRange(first, last),
        dayLogsInRange(first, last),
      ])
      const logByDate = new Map(logs.map((log) => [log.date, log]))
      const entriesByDate = new Map<string, Set<string>>()
      for (const entry of entries) {
        if (!entriesByDate.has(entry.date)) entriesByDate.set(entry.date, new Set())
        entriesByDate.get(entry.date)!.add(entry.habitId)
      }
      return Array.from({ length: daysInMonth }, (_, i) => {
        const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`
        const done = entriesByDate.get(date) ?? new Set()
        const log = logByDate.get(date)
        return {
          date,
          dayColor: log?.dayColor,
          doneCount: done.size,
          totalCount: habits.length,
          hasNote: Boolean(log?.note?.trim()),
          focusedDone: habitId ? done.has(habitId) : undefined,
        }
      })
    },

    /** The month as a picture: habit × day grid, daily bars, overall ring. */
    async getMonthProgress(year: number, month: number): Promise<MonthProgress> {
      const daysInMonth = new Date(year, month + 1, 0).getDate()
      const key = (day: number) =>
        `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      const [habits, entries, logs] = await Promise.all([
        activeHabits(),
        repository.listEntriesInRange(key(1), key(daysInMonth)),
        dayLogsInRange(key(1), key(daysInMonth)),
      ])
      const doneSet = new Set(entries.map((entry) => `${entry.habitId}|${entry.date}`))
      const colorByDate = new Map(logs.map((log) => [log.date, log.dayColor]))
      const habitRows = habits.map((habit) => {
        const doneByDay = Array.from({ length: daysInMonth }, (_, i) => doneSet.has(`${habit.id}|${key(i + 1)}`))
        const doneCount = doneByDay.filter(Boolean).length
        return { habit, doneByDay, doneCount, pct: Math.round((doneCount / daysInMonth) * 100) }
      })
      const dailyPct = Array.from({ length: daysInMonth }, (_, i) =>
        habits.length === 0
          ? 0
          : Math.round((habitRows.filter((row) => row.doneByDay[i]).length / habits.length) * 100),
      )
      const goal = habits.length * daysInMonth
      const completed = habitRows.reduce((sum, row) => sum + row.doneCount, 0)
      const weeks = Array.from({ length: Math.ceil(daysInMonth / 7) }, (_, w) => {
        const days = Math.min(7, daysInMonth - w * 7)
        const done = habitRows.reduce(
          (sum, row) => sum + row.doneByDay.slice(w * 7, w * 7 + days).filter(Boolean).length,
          0,
        )
        const possible = habits.length * days
        return { label: `Week ${w + 1}`, pct: possible === 0 ? 0 : Math.round((done / possible) * 100) }
      })
      return {
        daysInMonth,
        dailyPct,
        dayColors: Array.from({ length: daysInMonth }, (_, i) => colorByDate.get(key(i + 1))),
        weeks,
        habits: habitRows,
        goal,
        completed,
        left: goal - completed,
        pct: goal === 0 ? 0 : Math.round((completed / goal) * 100),
      }
    },

    async getTrends(): Promise<TrendsSummary> {
      const today = todayKey()
      const start30 = addDays(today, -29)
      const [habits, entries, logs] = await Promise.all([
        activeHabits(),
        repository.listEntriesInRange(start30, today),
        dayLogsInRange(start30, today),
      ])
      const total = habits.length
      const entriesByDate = new Map<string, Set<string>>()
      for (const entry of entries) {
        if (!entriesByDate.has(entry.date)) entriesByDate.set(entry.date, new Set())
        entriesByDate.get(entry.date)!.add(entry.habitId)
      }
      const doneOn = (date: string) => entriesByDate.get(date)?.size ?? 0

      let done7 = 0
      let done30 = 0
      for (let i = 0; i < 30; i++) {
        const date = addDays(today, -i)
        done30 += doneOn(date)
        if (i < 7) done7 += doneOn(date)
      }

      // Consecutive days where every active habit was done. An unfinished
      // today doesn't break a streak that's alive through yesterday.
      let perfectStreak = 0
      if (total > 0) {
        for (let i = doneOn(today) === total ? 0 : 1; doneOn(addDays(today, -i)) === total; i++) {
          perfectStreak++
        }
      }

      const greenDays30 = logs.filter((log) => log.dayColor === 'green').length
      const redDays30 = logs.filter((log) => log.dayColor === 'red').length

      const perHabit30 = habits.map((habit) => {
        let done = 0
        for (let i = 0; i < 30; i++) {
          if (entriesByDate.get(addDays(today, -i))?.has(habit.id)) done++
        }
        return { habit, pct: Math.round((done / 30) * 100) }
      })

      return {
        todayPct: pct(doneOn(today), total),
        last7Pct: pct(done7, total * 7),
        last30Pct: pct(done30, total * 30),
        perfectStreak,
        greenDays30,
        redDays30,
        perHabit30,
      }
    },

    async getWidgetOverview(): Promise<HabitsWidgetOverview> {
      const overview = await this.getDayOverview(todayKey())
      return {
        doneCount: overview.doneCount,
        totalCount: overview.totalCount,
        dayColor: overview.dayLog?.dayColor,
        habits: overview.habits.map(({ habit, done }) => ({ id: habit.id, name: habit.name, color: habit.color, done })),
      }
    },
  }
}

export type HabitsService = ReturnType<typeof createHabitsService>
