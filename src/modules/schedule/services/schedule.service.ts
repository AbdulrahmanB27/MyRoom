import { removeLinksFor } from '@/core/links/linkService'
import { inTurn } from '@/core/storage/writeQueue'
import { addDays, parseDateKey, todayKey } from '@/core/utils/dates'
import { createSettingsService } from '@/core/settings/settingsService'
import type { StorageInterface } from '@/core/types'
import { createScheduleRepository } from '../storage/schedule.repository'
import { scheduleSettingsDefaults, type ScheduleSettings, type WeekendKind } from '../settings'
import { sleepHoursOnDate, sleepMinutes } from '../utils/time'
import {
  HOURS_PER_DAY,
  SCHEDULE_COLORS,
  SCHEDULE_DAYS_COLLECTION,
  SEEDED_CATEGORIES,
  SEEDED_SLEEP,
  emptySlots,
  type ScheduleCategory,
  type ScheduleDay,
  type ScheduleDayType,
  type ScheduleTemplate,
} from '../schema'

/** A day as views consume it: always 24 slots, persisted or not. */
export interface DayLog {
  date: string
  slots: (string | null)[]
  sleepStart?: string
  sleepEnd?: string
  sleepQuality?: number
}

export interface BalanceRow {
  category: ScheduleCategory
  actualHours: number
  idealHours: number
}

export interface BalanceSummary {
  rangeDays: number
  rows: BalanceRow[]
  /** Painted slots over all possible slots in the range, 0–100. */
  coveragePct: number
  avgSleepMinutes: number | undefined
}

/** The dashboard's Schedule panel and key number (manifest `insight`), from one read. */
export interface ScheduleInsight {
  today: string
  /** Monday of this week: the hours run from it to today. */
  weekStart: string
  /** This week's painted hours by category, most first — awake hours: sleep has its nights below. */
  hours: { category: ScheduleCategory; hours: number }[]
  /** All of them together. */
  awakeHours: number
  /** The last seven nights, oldest first, the last being last night (today's log): minutes slept, or undefined. */
  nights: { date: string; minutes: number | undefined }[]
  /** Over the nights logged among those seven, and among the seven before them. */
  avgSleepMinutes: number | undefined
  previousAvgSleepMinutes: number | undefined
}

/**
 * Awake hours by category over some days' slots — sleep has its nights —
 * most first, and all of them together. Paint whose category is gone
 * (deleted on another device) has nothing to show it as, so it isn't counted.
 */
export function awakeHoursOf(
  categories: ScheduleCategory[],
  days: (string | null)[][],
): Pick<ScheduleInsight, 'hours' | 'awakeHours'> {
  const sleepId = categories.find((category) => category.system === 'sleep')?.id
  const counts = new Map<string, number>()
  for (const slots of days) {
    for (const slot of slots) {
      if (slot !== null && slot !== sleepId) counts.set(slot, (counts.get(slot) ?? 0) + 1)
    }
  }
  const hours = categories
    .filter((category) => counts.has(category.id))
    .map((category) => ({ category, hours: counts.get(category.id)! }))
    .sort((a, b) => b.hours - a.hours)
  return { hours, awakeHours: hours.reduce((sum, row) => sum + row.hours, 0) }
}

function averageOf(values: (number | undefined)[]): number | undefined {
  const logged = values.filter((value): value is number => value !== undefined)
  return logged.length > 0 ? Math.round(logged.reduce((sum, value) => sum + value, 0) / logged.length) : undefined
}

export interface ScheduleWidgetOverview {
  slots: (string | null)[]
  /** Colors for the painted slots, resolved for direct rendering. */
  colors: (string | null)[]
  loggedHours: number
  sleepMinutes: number | undefined
  /** Most-painted non-sleep category color today, if anything's painted. */
  dominantColor: string | undefined
}

const normalizeSlots = (slots: (string | null)[] | undefined): (string | null)[] => {
  const next = emptySlots()
  for (let h = 0; h < HOURS_PER_DAY; h++) next[h] = slots?.[h] ?? null
  return next
}

function weekendDaysOf(kind: WeekendKind): number[] {
  return kind === 'fri-sat' ? [5, 6] : [6, 0]
}

/**
 * Schedule business logic: category seeding, hour painting, the sleep
 * auto-paint contract, ideal templates, and the actual-vs-ideal read.
 * Painting is always explicit-wins: fill helpers (sleep, copy yesterday,
 * apply ideal) only ever land on empty cells.
 */
export function createScheduleService(storage: StorageInterface) {
  const repository = createScheduleRepository(storage)
  const settings = createSettingsService(storage)

  // Every surface makes its own service, so this flag only saves re-reads;
  // the fixed seed ids are what keep racing first loads to one set.
  let seeded = false
  async function ensureSeeded(): Promise<void> {
    if (seeded) return
    const existing = await repository.listCategories(true)
    if (existing.length === 0) {
      for (const { id, ...seed } of SEEDED_CATEGORIES) await repository.createCategory(seed, { id })
    }
    seeded = true
  }

  async function sleepCategory(): Promise<ScheduleCategory> {
    await ensureSeeded()
    const all = await repository.listCategories(true)
    const found = all.find((category) => category.system === 'sleep')
    if (found) return found
    // Data predating the seed (e.g. partial imports) heals itself.
    const { id, ...seed } = SEEDED_SLEEP
    return repository.createCategory(seed, { id })
  }

  async function getDayRecord(date: string): Promise<ScheduleDay | undefined> {
    return repository.getDay(date)
  }

  /**
   * Writes to the days' hours take turns in this window, so a category
   * delete clearing its hours and a paint landing meanwhile never write
   * back each other's stale copy of a day.
   */
  const onDays = <T>(change: () => Promise<T>) => inTurn(storage, SCHEDULE_DAYS_COLLECTION, change)

  function upsertSlots(date: string, mutate: (slots: (string | null)[]) => void): Promise<DayLog> {
    return onDays(async () => {
      const existing = await getDayRecord(date)
      const slots = normalizeSlots(existing?.slots)
      mutate(slots)
      if (existing) return toDayLog(await repository.updateDay(existing.id, { slots }))
      return toDayLog(await repository.createDay({ date, slots }))
    })
  }

  const toDayLog = (day: ScheduleDay | undefined, date?: string): DayLog =>
    day
      ? {
          date: day.date,
          slots: normalizeSlots(day.slots),
          sleepStart: day.sleepStart,
          sleepEnd: day.sleepEnd,
          sleepQuality: day.sleepQuality,
        }
      : { date: date!, slots: emptySlots() }

  async function weekendKind(): Promise<WeekendKind> {
    const values = (await settings.getModuleSettings('schedule', scheduleSettingsDefaults)) as ScheduleSettings
    return values.weekend
  }

  async function templateFor(dayType: ScheduleDayType): Promise<ScheduleTemplate> {
    const existing = await repository.getTemplate(dayType)
    if (existing) return existing
    // One ideal per day type, so the day type is the id: racing first reads write one record.
    return repository.createTemplate({ dayType, slots: emptySlots() }, { id: dayType })
  }

  return {
    /** Weekday/weekend for a date under the user's weekend setting. */
    async dayTypeOf(date: string): Promise<ScheduleDayType> {
      const weekend = weekendDaysOf(await weekendKind())
      return weekend.includes(parseDateKey(date).getDay()) ? 'weekend' : 'weekday'
    },

    async listCategories(includeArchived = false): Promise<ScheduleCategory[]> {
      await ensureSeeded()
      const all = await repository.listCategories(includeArchived)
      // Sleep first, then user categories oldest-first — stable palette order.
      return all.sort((a, b) =>
        a.system === 'sleep' ? -1 : b.system === 'sleep' ? 1 : a.createdAt.localeCompare(b.createdAt),
      )
    },

    async createCategory(input: { name: string; color?: string }): Promise<ScheduleCategory> {
      const name = input.name.trim()
      if (!name) throw new Error('a category needs a name')
      await ensureSeeded()
      const count = (await repository.listCategories(true)).length
      return repository.createCategory({
        name,
        color: input.color ?? SCHEDULE_COLORS[count % SCHEDULE_COLORS.length],
      })
    },

    async updateCategory(id: string, patch: Partial<Pick<ScheduleCategory, 'name' | 'color'>>) {
      if (patch.name !== undefined) {
        const name = patch.name.trim()
        if (!name) throw new Error('a category needs a name')
        patch = { ...patch, name }
      }
      return repository.updateCategory(id, patch)
    },

    async archiveCategory(id: string) {
      const all = await repository.listCategories(true)
      if (all.find((category) => category.id === id)?.system === 'sleep') {
        throw new Error('the sleep category is built in')
      }
      return repository.archiveCategory(id, true)
    },
    restoreCategory: (id: string) => repository.archiveCategory(id, false),

    /** The hours a category holds — on logged days and in the ideal days: what deleting it would clear. */
    async categoryUsage(id: string): Promise<{ hours: number; days: number; idealHours: number }> {
      const [days, templates] = await Promise.all([repository.listDays(), repository.listTemplates()])
      const held = (slots: (string | null)[] | undefined) => normalizeSlots(slots).filter((slot) => slot === id).length
      const painted = days.map((day) => held(day.slots)).filter((hours) => hours > 0)
      return {
        hours: painted.reduce((sum, hours) => sum + hours, 0),
        days: painted.length,
        idealHours: templates.reduce((sum, template) => sum + held(template.slots), 0),
      }
    },

    /**
     * Permanent: the category and its paint — every hour it holds, on the
     * days and in the ideal days, goes back to empty (archive keeps them in
     * its colour instead). Sleep is built in and stays.
     */
    async deleteCategory(id: string): Promise<void> {
      const all = await repository.listCategories(true)
      if (all.find((category) => category.id === id)?.system === 'sleep') {
        throw new Error('the sleep category is built in')
      }
      const clear = (slots: (string | null)[] | undefined) =>
        normalizeSlots(slots).map((slot) => (slot === id ? null : slot))
      // One pass, a write at a time: a write that fails stops it there and
      // throws, with the category still listed so Delete can finish the job.
      await onDays(async () => {
        for (const day of await repository.listDays()) {
          if (day.slots?.includes(id)) await repository.updateDay(day.id, { slots: clear(day.slots) })
        }
      })
      for (const template of await repository.listTemplates()) {
        if (template.slots?.includes(id)) await repository.updateTemplate(template.id, { slots: clear(template.slots) })
      }
      await repository.deleteCategory(id)
      await removeLinksFor(storage, 'schedule', [id])
    },

    async getDay(date: string): Promise<DayLog> {
      return toDayLog(await getDayRecord(date), date)
    },

    /** Paint (or erase, categoryId null) the given hours of a date. */
    async paintSlots(date: string, hours: number[], categoryId: string | null): Promise<DayLog> {
      if (categoryId !== null) {
        const known = await this.listCategories(true)
        if (!known.some((category) => category.id === categoryId)) throw new Error('unknown category')
      }
      return upsertSlots(date, (slots) => {
        for (const hour of hours) {
          if (hour >= 0 && hour < HOURS_PER_DAY) slots[hour] = categoryId
        }
      })
    },

    /**
     * Store last night's sleep times and repaint the sleep fill: the
     * category's previous cells clear, the new range lands on empty
     * cells only — hand-painted activities always win.
     */
    async setSleep(
      date: string,
      sleep: { sleepStart?: string; sleepEnd?: string; sleepQuality?: number },
    ): Promise<DayLog> {
      const sleepCat = await sleepCategory()
      return onDays(async () => {
        const existing = await getDayRecord(date)
        const slots = normalizeSlots(existing?.slots)
        for (let h = 0; h < HOURS_PER_DAY; h++) {
          if (slots[h] === sleepCat.id) slots[h] = null
        }
        if (sleep.sleepStart && sleep.sleepEnd) {
          for (const hour of sleepHoursOnDate(sleep.sleepStart, sleep.sleepEnd)) {
            if (slots[hour] === null) slots[hour] = sleepCat.id
          }
        }
        const patch = { ...sleep, slots }
        if (existing) return toDayLog(await repository.updateDay(existing.id, patch))
        return toDayLog(await repository.createDay({ date, ...patch }))
      })
    },

    /** Copy the previous day's paint into this date's empty cells. */
    async copyPreviousDay(date: string): Promise<DayLog> {
      const previous = await getDayRecord(addDays(date, -1))
      const source = normalizeSlots(previous?.slots)
      return upsertSlots(date, (slots) => {
        for (let h = 0; h < HOURS_PER_DAY; h++) {
          if (slots[h] === null) slots[h] = source[h]
        }
      })
    },

    /** Fill this date's empty cells from its day type's ideal template. */
    async applyIdeal(date: string): Promise<DayLog> {
      const template = await templateFor(await this.dayTypeOf(date))
      const source = normalizeSlots(template.slots)
      return upsertSlots(date, (slots) => {
        for (let h = 0; h < HOURS_PER_DAY; h++) {
          if (slots[h] === null) slots[h] = source[h]
        }
      })
    },

    /** Seven day logs starting at startDate (virtual empties included). */
    async getWeek(startDate: string): Promise<DayLog[]> {
      const end = addDays(startDate, 6)
      const records = await repository.listDaysInRange(startDate, end)
      const byDate = new Map(records.map((day) => [day.date, day]))
      return Array.from({ length: 7 }, (_, i) => {
        const date = addDays(startDate, i)
        return toDayLog(byDate.get(date), date)
      })
    },

    async getTemplates(): Promise<Record<ScheduleDayType, ScheduleTemplate>> {
      return {
        weekday: await templateFor('weekday'),
        weekend: await templateFor('weekend'),
      }
    },

    async paintTemplateSlots(
      dayType: ScheduleDayType,
      hours: number[],
      categoryId: string | null,
    ): Promise<ScheduleTemplate> {
      const template = await templateFor(dayType)
      const slots = normalizeSlots(template.slots)
      for (const hour of hours) {
        if (hour >= 0 && hour < HOURS_PER_DAY) slots[hour] = categoryId
      }
      return repository.updateTemplate(template.id, { slots })
    },

    /**
     * Actual vs ideal hours per category over the last `rangeDays` days
     * ending today — the module's reason to exist.
     */
    async getBalance(rangeDays = 7): Promise<BalanceSummary> {
      const today = todayKey()
      const start = addDays(today, -(rangeDays - 1))
      const [categories, records, templates, weekend] = await Promise.all([
        this.listCategories(true),
        repository.listDaysInRange(start, today),
        this.getTemplates(),
        weekendKind(),
      ])
      const weekendDays = weekendDaysOf(weekend)
      const byDate = new Map(records.map((day) => [day.date, day]))
      // Paint whose category is gone (deleted on another device) draws as empty, so it counts as empty.
      const known = new Set(categories.map((category) => category.id))

      const actual = new Map<string, number>()
      const ideal = new Map<string, number>()
      let painted = 0
      const sleepDurations: number[] = []
      for (let i = 0; i < rangeDays; i++) {
        const date = addDays(today, -i)
        const record = byDate.get(date)
        for (const slot of normalizeSlots(record?.slots)) {
          if (slot !== null && known.has(slot)) {
            painted++
            actual.set(slot, (actual.get(slot) ?? 0) + 1)
          }
        }
        const dayType = weekendDays.includes(parseDateKey(date).getDay()) ? 'weekend' : 'weekday'
        for (const slot of normalizeSlots(templates[dayType].slots)) {
          if (slot !== null) ideal.set(slot, (ideal.get(slot) ?? 0) + 1)
        }
        if (record?.sleepStart && record?.sleepEnd) {
          const minutes = sleepMinutes(record.sleepStart, record.sleepEnd)
          if (minutes !== undefined && minutes > 0) sleepDurations.push(minutes)
        }
      }

      const rows = categories
        .map((category) => ({
          category,
          actualHours: actual.get(category.id) ?? 0,
          idealHours: ideal.get(category.id) ?? 0,
        }))
        .filter((row) => row.actualHours > 0 || row.idealHours > 0 || !row.category.archived)
        .sort((a, b) => b.idealHours + b.actualHours - (a.idealHours + a.actualHours))

      return {
        rangeDays,
        rows,
        coveragePct: Math.round((painted / (rangeDays * HOURS_PER_DAY)) * 100),
        avgSleepMinutes:
          sleepDurations.length > 0
            ? Math.round(sleepDurations.reduce((sum, m) => sum + m, 0) / sleepDurations.length)
            : undefined,
      }
    },

    /**
     * The dashboard insight: where this week's awake hours went, by
     * category (Monday to today), and the last seven nights' sleep with its
     * average beside the seven before. A night counts once its bed and wake
     * times are logged; painted Sleep cells alone don't make one.
     */
    async getInsight(options: { today?: string } = {}): Promise<ScheduleInsight> {
      const { today = todayKey() } = options
      const weekStart = addDays(today, -((parseDateKey(today).getDay() + 6) % 7))
      const from = addDays(today, -13) < weekStart ? addDays(today, -13) : weekStart
      const [categories, records] = await Promise.all([
        this.listCategories(true),
        repository.listDaysInRange(from, today),
      ])
      const byDate = new Map(records.map((day) => [day.date, day]))
      const week: (string | null)[][] = []
      for (let date = weekStart; date <= today; date = addDays(date, 1)) {
        week.push(normalizeSlots(byDate.get(date)?.slots))
      }
      const { hours, awakeHours } = awakeHoursOf(categories, week)

      const nightOf = (date: string): number | undefined => {
        const record = byDate.get(date)
        const minutes =
          record?.sleepStart && record.sleepEnd ? sleepMinutes(record.sleepStart, record.sleepEnd) : undefined
        return minutes !== undefined && minutes > 0 ? minutes : undefined
      }
      const nights = Array.from({ length: 7 }, (_, i) => {
        const date = addDays(today, i - 6)
        return { date, minutes: nightOf(date) }
      })
      return {
        today,
        weekStart,
        hours,
        awakeHours,
        nights,
        avgSleepMinutes: averageOf(nights.map((night) => night.minutes)),
        previousAvgSleepMinutes: averageOf(Array.from({ length: 7 }, (_, i) => nightOf(addDays(today, i - 13)))),
      }
    },

    async getWidgetOverview(): Promise<ScheduleWidgetOverview> {
      const [day, categories] = await Promise.all([this.getDay(todayKey()), this.listCategories(true)])
      const colorById = new Map(categories.map((category) => [category.id, category.color]))
      const sleepId = categories.find((category) => category.system === 'sleep')?.id
      const counts = new Map<string, number>()
      for (const slot of day.slots) {
        if (slot !== null && slot !== sleepId) counts.set(slot, (counts.get(slot) ?? 0) + 1)
      }
      const dominant = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
      return {
        slots: day.slots,
        colors: day.slots.map((slot) => (slot === null ? null : (colorById.get(slot) ?? null))),
        // Paint whose category is gone draws as empty, so it isn't logged.
        loggedHours: day.slots.filter((slot) => slot !== null && colorById.has(slot)).length,
        sleepMinutes:
          day.sleepStart && day.sleepEnd ? sleepMinutes(day.sleepStart, day.sleepEnd) : undefined,
        dominantColor: dominant ? colorById.get(dominant) : undefined,
      }
    },
  }
}

export type ScheduleService = ReturnType<typeof createScheduleService>
