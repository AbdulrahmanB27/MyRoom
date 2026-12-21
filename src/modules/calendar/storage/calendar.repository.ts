import type { CreateInput, StorageInterface } from '@/core/types'
import { CALENDAR_EVENTS_COLLECTION, type CalendarEvent } from '../schema'

/** Translates Calendar needs into shared storage calls. No business rules here. */
export function createCalendarRepository(storage: StorageInterface) {
  const events = storage.store<CalendarEvent>(CALENDAR_EVENTS_COLLECTION)

  return {
    listEvents: (includeArchived = false) => events.list({ includeArchived, sortBy: 'date', sortDir: 'asc' }),
    getEvent: (id: string) => events.getById(id),
    createEvent: (input: CreateInput<CalendarEvent>) => events.create(input),
    updateEvent: (id: string, patch: Partial<Omit<CalendarEvent, 'id' | 'userId' | 'createdAt'>>, expected?: CalendarEvent) =>
      events.update(id, patch, expected),
    archiveEvent: (id: string, archived = true, archivedAt?: string) => events.archive(id, archived, archivedAt),
    deleteEvent: (id: string) => events.delete(id),
  }
}

export type CalendarRepository = ReturnType<typeof createCalendarRepository>
