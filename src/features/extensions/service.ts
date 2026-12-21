import { removeLinksFor } from '@/core/links/linkService'
import { inTurn } from '@/core/storage/writeQueue'
import { isDateKey } from '@/core/utils/dates'
import type { BaseEntity, ModuleItemRef, StorageInterface } from '@/core/types'
import { MAX_INSTALLED, moduleId, parseDefinition, validateStoredDefinition, type Definition, type ListDefinition } from './schema'

export interface Installation extends BaseEntity {
  definition: Definition
  enabled: boolean
}

const INSTALLS = 'core.extensions'

function validateInstall(row: Installation): Installation {
  const definition = validateStoredDefinition(row.definition)
  if (row.id !== moduleId(definition) || typeof row.enabled !== 'boolean') {
    throw new Error('Invalid saved extension.')
  }
  return { ...row, definition }
}

export function extensionService(storage: StorageInterface) {
  const installs = storage.store<Installation>(INSTALLS)
  return {
    async list() {
      const rows: Installation[] = []
      const removed: Installation[] = []
      let skipped = 0
      for (const row of await installs.list({ includeArchived: true, sortBy: 'createdAt', sortDir: 'asc' })) {
        try {
          const installation = validateInstall(row)
          if (installation.archived) removed.push(installation)
          else if (rows.length < MAX_INSTALLED) rows.push(installation)
          else skipped++
        } catch {
          // A malformed backup entry must not break the whole hub.
          skipped++
        }
      }
      return { rows, removed, skipped }
    },
    install(input: Definition) {
      return inTurn(storage, INSTALLS, async () => {
        const definition = validateStoredDefinition(input)
        const id = moduleId(definition)
        const current = await installs.getById(id)
        if (current && !current.archived) throw new Error('That extension ID is already installed.')
        if ((await installs.list()).length >= MAX_INSTALLED) {
          throw new Error(`Remove an extension before adding more than ${MAX_INSTALLED}.`)
        }
        if (current) {
          // Never reinterpret entries left behind by another definition under this ID.
          if (JSON.stringify(validateInstall(current).definition) !== JSON.stringify(definition)) {
            throw new Error('Another extension already owns this ID. Choose a new ID to keep the entries separate.')
          }
          await installs.update(id, { enabled: true })
          return installs.archive(id, false)
        }
        return installs.create({ definition, enabled: true }, { id })
      })
    },
    enable(id: string, enabled: boolean) {
      return inTurn(storage, INSTALLS, () => installs.update(id, { enabled }))
    },
    remove(id: string) {
      return inTurn(storage, INSTALLS, () => installs.archive(id))
    },
  }
}

export type EntryValues = Record<string, string | number | boolean>
export interface Entry extends BaseEntity {
  title: string
  values: EntryValues
}

export function cleanEntry(definition: ListDefinition, title: string, values: EntryValues) {
  if (typeof title !== 'string' || !title.trim() || title.length > 240) throw new Error('Enter a title of up to 240 characters.')
  const clean: EntryValues = {}
  for (const field of definition.fields) {
    const value = values[field.key]
    if (value === undefined || value === '') continue
    if (field.type === 'checkbox' && typeof value === 'boolean') clean[field.key] = value
    else if (field.type === 'date' && typeof value === 'string' && isDateKey(value)) clean[field.key] = value
    else if (field.type === 'number' && (typeof value === 'string' || typeof value === 'number') && String(value).trim() && Number.isFinite(Number(value))) {
      clean[field.key] = Number(value)
    } else if (field.type === 'text' && typeof value === 'string' && value.length <= 500) clean[field.key] = value.trim()
    else throw new Error(`Check the value for “${field.label}”.`)
  }
  return { title: title.trim(), values: clean }
}

export function entrySummary(definition: ListDefinition, values: EntryValues): string {
  return definition.fields.flatMap((field) => {
    const value = values[field.key]
    if (typeof value === 'boolean') return value ? [field.label] : []
    return value === undefined || value === '' ? [] : [`${field.label} · ${value}`]
  }).join('   /   ')
}

export function entryService(storage: StorageInterface, input: ListDefinition) {
  const definition = parseDefinition(input)
  const id = moduleId(definition)
  const entries = storage.store<Entry>(id + '.entries')
  function ref(entry: Entry): ModuleItemRef {
    return { id: entry.id, title: entry.title, subtitle: entrySummary(definition, entry.values), type: 'entry', path: 'item/' + encodeURIComponent(entry.id) }
  }
  async function list() {
    return (await entries.list({ sortBy: 'updatedAt', sortDir: 'desc' })).map((entry) =>
      ({ ...entry, ...cleanEntry(definition, entry.title, entry.values) }))
  }
  return {
    list,
    create(title: string, values: EntryValues = {}) {
      return entries.create(cleanEntry(definition, title, values))
    },
    update(entryId: string, title: string, values: EntryValues) {
      return entries.update(entryId, cleanEntry(definition, title, values))
    },
    async remove(entryId: string) {
      await entries.delete(entryId)
      await removeLinksFor(storage, id, [entryId])
    },
    async search(query: string) {
      const needle = query.trim().toLowerCase()
      return (await list()).map(ref).filter((item) => (item.title + ' ' + item.subtitle).toLowerCase().includes(needle))
    },
    async resolve(type: string, entryId: string) {
      if (type !== 'entry') return
      const entry = await entries.getById(entryId)
      if (entry && !entry.archived) return ref(entry)
    },
  }
}
