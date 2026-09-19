import { LOCAL_USER_ID } from '../user'
import { randomUUID } from '../utils/uuid'
import type { BaseEntity, CreateInput, ListQuery } from '../types'

/**
 * Pure entity logic shared by every adapter, so local and cloud storage
 * can never drift in behavior.
 */

// Monotonic creation clock: entities created within the same millisecond
// would otherwise share createdAt, making "newest first" ordering unstable.
let lastCreationMs = 0
function nextCreationTimestamp(): string {
  const now = Date.now()
  lastCreationMs = now > lastCreationMs ? now : lastCreationMs + 1
  return new Date(lastCreationMs).toISOString()
}

export function newEntity<T extends BaseEntity>(input: CreateInput<T>): T {
  const now = nextCreationTimestamp()
  return {
    ...input,
    id: randomUUID(),
    userId: LOCAL_USER_ID,
    createdAt: now,
    updatedAt: now,
    archived: input.archived ?? false,
  } as T
}

export function applyPatch<T extends BaseEntity>(
  entity: T,
  patch: Partial<Omit<T, 'id' | 'userId' | 'createdAt'>>,
): T {
  return {
    ...entity,
    ...patch,
    id: entity.id,
    userId: entity.userId,
    createdAt: entity.createdAt,
    updatedAt: new Date().toISOString(),
  }
}

export function applyArchive<T extends BaseEntity>(entity: T, archived: boolean): T {
  return applyPatch(entity, {
    archived,
    archivedAt: archived ? new Date().toISOString() : undefined,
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
