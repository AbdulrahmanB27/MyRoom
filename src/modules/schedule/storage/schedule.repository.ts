import type { CreateInput, CreateOptions, StorageInterface } from '@/core/types'
import {
  SCHEDULE_CATEGORIES_COLLECTION,
  SCHEDULE_DAYS_COLLECTION,
  SCHEDULE_TEMPLATES_COLLECTION,
  type ScheduleCategory,
  type ScheduleDay,
  type ScheduleDayType,
  type ScheduleTemplate,
} from '../schema'

/** Translates Schedule needs into shared storage calls. No business rules. */
export function createScheduleRepository(storage: StorageInterface) {
  const categories = storage.store<ScheduleCategory>(SCHEDULE_CATEGORIES_COLLECTION)
  const days = storage.store<ScheduleDay>(SCHEDULE_DAYS_COLLECTION)
  const templates = storage.store<ScheduleTemplate>(SCHEDULE_TEMPLATES_COLLECTION)

  return {
    listCategories: (includeArchived = false) => categories.list({ includeArchived }),
    createCategory: (input: CreateInput<ScheduleCategory>, options?: CreateOptions) =>
      categories.create(input, options),
    updateCategory: (id: string, patch: Partial<Pick<ScheduleCategory, 'name' | 'color'>>) =>
      categories.update(id, patch),
    archiveCategory: (id: string, archived = true) => categories.archive(id, archived),
    deleteCategory: (id: string) => categories.delete(id),

    async getDay(date: string): Promise<ScheduleDay | undefined> {
      return (await days.list({ filter: { date } }))[0]
    },
    listDays: () => days.list({}),
    async listDaysInRange(start: string, end: string): Promise<ScheduleDay[]> {
      return (await days.list({})).filter((day) => day.date >= start && day.date <= end)
    },
    // One day per date, so the date is the id (as the day-log migration has
    // it): two devices painting the same day make one record that merges.
    createDay: (input: CreateInput<ScheduleDay>) => days.create(input, { id: input.date }),
    updateDay: (id: string, patch: Partial<Omit<ScheduleDay, 'id' | 'userId' | 'createdAt' | 'date'>>) =>
      days.update(id, patch),

    async getTemplate(dayType: ScheduleDayType): Promise<ScheduleTemplate | undefined> {
      return (await templates.list({ filter: { dayType } }))[0]
    },
    listTemplates: () => templates.list({}),
    createTemplate: (input: CreateInput<ScheduleTemplate>, options?: CreateOptions) =>
      templates.create(input, options),
    updateTemplate: (id: string, patch: Partial<Pick<ScheduleTemplate, 'slots'>>) => templates.update(id, patch),
  }
}

export type ScheduleRepository = ReturnType<typeof createScheduleRepository>
