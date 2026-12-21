/** Version 1 is data only. Nothing in a document selects code, storage, URLs, HTML or CSS. */
export const icons = ['book', 'leaf', 'list', 'dumbbell', 'film', 'plane', 'pen', 'star'] as const
export const accents = ['teal', 'violet', 'amber', 'blue', 'rose'] as const
export const fieldTypes = ['text', 'number', 'date', 'checkbox'] as const
export const MAX_FIELDS = 8
export const MAX_BYTES = 16 * 1024
export const MAX_INSTALLED = 40
export const builtins = ['youtube', 'twitch', 'roblox', 'play', 'instagram', 'gym'] as const
export type Builtin = (typeof builtins)[number]
const builtinIds: Record<Builtin, string> = {
  youtube: 'youtube', twitch: 'twitch', roblox: 'roblox-creator-stats',
  play: 'google-play-vitals', instagram: 'instagram-insights', gym: 'gym-tracker',
}
export function needsOnline(definition: Definition) {
  return typeof definition === 'string' && definition !== 'gym' && definition !== 'instagram'
}

export interface Field {
  key: string
  label: string
  type: (typeof fieldTypes)[number]
}

export interface ListDefinition {
  schemaVersion: 1
  id: string
  name: string
  description: string
  icon: (typeof icons)[number]
  accent: (typeof accents)[number]
  fields: Field[]
}

// Only bundled code can implement an integration. Imported files always use the list renderer.
export type Definition = ListDefinition | Builtin
export const moduleId = (definition: Definition) => 'ext-' + (typeof definition === 'string' ? builtinIds[definition] : definition.id)

function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object.')
  const unknown = Object.keys(value).find((key) => !keys.includes(key))
  if (unknown !== undefined) throw new Error(`Unsupported property “${unknown.slice(0, 40)}”.`)
  return value as Record<string, unknown>
}

function choice<T extends string>(value: unknown, options: readonly T[], label: string): T {
  if (typeof value !== 'string' || !(options as readonly string[]).includes(value)) {
    throw new Error(`${label} must be one of ${options.join(', ')}.`)
  }
  return value as T
}

function text(value: unknown, max: number, label: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u202a-\u202e\u2066-\u2069]/u.test(value)) {
    throw new Error(`${label} must contain 1–${max} characters.`)
  }
  return value.trim()
}

const reserved = new Set([
  'title', 'constructor', 'prototype', 'id', 'twitch', 'youtube', 'dashboard', 'settings',
  'ideas', 'tasks', 'habits', 'calendar', 'quotes', 'goals', 'schedule',
])

function identifier(value: unknown, label: string, forbidden: Set<string>): string {
  if (typeof value !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(value) || forbidden.has(value)) {
    throw new Error(`Choose a unique ${label} using up to 40 lowercase letters, digits and hyphens. Start with a letter.`)
  }
  return value
}

export function parseDefinition(input: unknown): ListDefinition {
  const data = object(input, ['schemaVersion', 'id', 'name', 'description', 'icon', 'accent', 'fields'])
  if (data.schemaVersion !== 1) throw new Error('Only MyRoom extension schema version 1 is supported.')
  if (!Array.isArray(data.fields) || data.fields.length > MAX_FIELDS) {
    throw new Error(`Use an array of up to ${MAX_FIELDS} fields.`)
  }
  const usedKeys = new Set(['title', 'constructor', 'prototype'])
  const usedLabels = new Set(['title'])
  return {
    schemaVersion: 1,
    id: identifier(data.id, 'extension ID', reserved),
    name: text(data.name, 40, 'Name'),
    description: text(data.description, 180, 'Description'),
    icon: choice(data.icon, icons, 'Icon'),
    accent: choice(data.accent, accents, 'Accent'),
    fields: data.fields.map((item) => {
      const field = object(item, ['key', 'label', 'type'])
      const key = identifier(field.key, 'field key', usedKeys)
      const label = text(field.label, 40, 'Field name')
      if (usedLabels.has(label.toLowerCase())) throw new Error(`Field “${label}” is already in use.`)
      usedKeys.add(key)
      usedLabels.add(label.toLowerCase())
      return { key, label, type: choice(field.type, fieldTypes, 'Field type') }
    }),
  }
}

export function readDefinition(raw: string): ListDefinition {
  if (new TextEncoder().encode(raw).length > MAX_BYTES) throw new Error('Choose a definition of 16 KB or less.')
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error('The file could not be read as JSON.')
  }
  return parseDefinition(data)
}

export const validateStoredDefinition = (data: unknown): Definition =>
  typeof data === 'string' ? choice(data, builtins, 'Integration') : parseDefinition(data)
