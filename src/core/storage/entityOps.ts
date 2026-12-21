import { LOCAL_USER_ID } from '../user'
import { randomUUID } from '../utils/uuid'
import type { BaseEntity, CreateInput, ListQuery } from '../types'

/**
 * Pure entity logic shared by every adapter, so local and cloud storage
 * can never drift in behavior.
 */

// Monotonic clock for createdAt and updatedAt: writes within the same
// millisecond would otherwise share (or, after a bump, reverse) their
// timestamps, making "newest first" ordering — and "the most recently
// updated record wins" lookups like settings' — unstable.
let lastMs = 0
function nextTimestamp(): string {
  const now = Date.now()
  lastMs = now > lastMs ? now : lastMs + 1
  return new Date(lastMs).toISOString()
}

/** `id` is a caller-chosen natural key (see CreateOptions); otherwise a fresh UUID. */
export function newEntity<T extends BaseEntity>(input: CreateInput<T>, id: string = randomUUID()): T {
  const now = nextTimestamp()
  return {
    ...input,
    id,
    userId: LOCAL_USER_ID,
    createdAt: now,
    updatedAt: now,
    archived: input.archived ?? false,
  } as T
}

export function applyPatch<T extends BaseEntity>(
  entity: T,
  patch: Partial<Omit<T, 'id' | 'userId' | 'createdAt'>>,
  expected?: T,
): T {
  if (expected && JSON.stringify(expected) !== JSON.stringify(entity)) {
    throw new Error('The MyRoom record changed. Check again before syncing.')
  }
  return {
    ...entity,
    ...patch,
    id: entity.id,
    userId: entity.userId,
    createdAt: entity.createdAt,
    updatedAt: nextTimestamp(),
  }
}

/** `at`: when it was archived — now, unless an undone restore puts the first date back. */
export function applyArchive<T extends BaseEntity>(entity: T, archived: boolean, at = new Date().toISOString()): T {
  return applyPatch(entity, {
    archived,
    archivedAt: archived ? at : undefined,
  } as Partial<Omit<T, 'id' | 'userId' | 'createdAt'>>)
}

export function applyQuery<T extends BaseEntity>(items: T[], query: ListQuery = {}): T[] {
  const { filter, includeArchived = false, sortBy = 'updatedAt', sortDir = 'desc', limit } = query
  let result = items.filter((item) => includeArchived || !item.archived)
  if (filter) {
    result = result.filter((item) =>
      Object.entries(filter).every(([key, value]) => (item as Record<string, unknown>)[key] === value),
    )
  }
  result.sort((a, b) => {
    const av = (a as Record<string, unknown>)[sortBy]
    const bv = (b as Record<string, unknown>)[sortBy]
    if (av === bv) return 0
    if (av === undefined || av === null) return 1
    if (bv === undefined || bv === null) return -1
    const order = av < bv ? -1 : 1
    return sortDir === 'asc' ? order : -order
  })
  return limit !== undefined ? result.slice(0, limit) : result
}

export function matchesSearch<T extends BaseEntity>(
  entity: T,
  text: string,
  fields: (keyof T & string)[],
): boolean {
  const needle = text.trim().toLowerCase()
  if (needle === '') return false
  return fields.some((field) => {
    const value = entity[field]
    return typeof value === 'string' && value.toLowerCase().includes(needle)
  })
}
