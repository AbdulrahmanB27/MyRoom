import type { InsightDefinition, ModuleManifest, RemindersDefinition, WidgetDefinition } from '../types'

export interface RegisteredWidget {
  module: ModuleManifest
  widget: WidgetDefinition
}

export interface RegisteredInsight {
  module: ModuleManifest
  insight: InsightDefinition
}

export interface RegisteredReminders {
  module: ModuleManifest
  reminders: RemindersDefinition
}

export interface ModuleRegistry {
  register(manifest: ModuleManifest): void
  /** Atomically replace only the optional modules, leaving the compiled set intact. */
  replaceExtensions(manifests: ModuleManifest[]): void
  subscribe(listener: () => void): () => void
  snapshot(): readonly ModuleManifest[]
  getAll(): ModuleManifest[]
  get(id: string): ModuleManifest | undefined
  getByBasePath(basePath: string): ModuleManifest | undefined
  getWidgets(): RegisteredWidget[]
  /** The modules that declare a dashboard insight, in registration order (the caller leaves out hidden ones). */
  getInsights(): RegisteredInsight[]
  /** The modules that can remind about something, in registration order (the caller leaves out hidden ones). */
  getReminders(): RegisteredReminders[]
}

const BASE_PATH_PATTERN = /^[a-z][a-z0-9-]*$/
/** A reminder kind's id: it is half of the key its switch is kept by (`<module id>.<id>`). */
const REMINDER_KIND_PATTERN = /^[a-z][a-z0-9-]*$/

export function validateManifest(manifest: Partial<ModuleManifest>): string[] {
  const errors: string[] = []
  const required: (keyof ModuleManifest)[] = [
    'id',
    'name',
    'version',
    'description',
    'icon',
    'accentColor',
    'category',
    'basePath',
    'View',
    'widget',
    'settings',
  ]
  for (const field of required) {
    if (manifest[field] === undefined || manifest[field] === '') {
      errors.push(`missing required field: ${field}`)
    }
  }
  if (typeof manifest.supportsStandalone !== 'boolean') {
    errors.push('supportsStandalone must be declared explicitly')
  }
  if (typeof manifest.supportsHub !== 'boolean') {
    errors.push('supportsHub must be declared explicitly')
  }
  if (manifest.supportsStandalone === false && manifest.supportsHub === false) {
    errors.push('module must support at least one of standalone or hub')
  }
  if (manifest.basePath && !BASE_PATH_PATTERN.test(manifest.basePath)) {
    errors.push(`basePath must match ${BASE_PATH_PATTERN}: got "${manifest.basePath}"`)
  }
  if (!Array.isArray(manifest.collections)) {
    errors.push('collections must be an array')
  } else {
    for (const collection of manifest.collections) {
      if (manifest.id && !collection.startsWith(`${manifest.id}.`)) {
        errors.push(`collection "${collection}" must be namespaced under "${manifest.id}."`)
      }
    }
  }
  if (!Array.isArray(manifest.navItems)) {
    errors.push('navItems must be an array')
  }
  // Optional, but a declared full view must be whole: the shell mounts it without checking.
  const full = manifest.fullView
  if (full !== undefined) {
    const component = typeof full === 'object' && full !== null ? full.Component : undefined
    if (typeof component !== 'function' && (typeof component !== 'object' || component === null)) {
      errors.push('fullView.Component is required')
    } else if (full.minWidth !== undefined && !(typeof full.minWidth === 'number' && full.minWidth > 0)) {
      errors.push(`fullView.minWidth must be a positive number: got ${String(full.minWidth)}`)
    }
  }
  // Optional, but a declared insight must be whole: the dashboard renders it without checking.
  const insight = manifest.insight
  if (insight !== undefined) {
    if (typeof insight !== 'object' || insight === null) {
      errors.push('insight must be an object')
    } else {
      if (typeof insight.title !== 'string' || insight.title.trim() === '') errors.push('insight.title is required')
      if (insight.Component === undefined || insight.Component === null) errors.push('insight.Component is required')
      if (insight.span !== undefined && insight.span !== 1 && insight.span !== 2) {
        errors.push(`insight.span must be 1 or 2: got ${String(insight.span)}`)
      }
      if (insight.Stat !== undefined && typeof insight.Stat !== 'function' && typeof insight.Stat !== 'object') {
        errors.push('insight.Stat must be a component')
      }
    }
  }
  // Optional, but declared reminders must be whole: Settings draws a switch per kind, by its id.
  const reminders = manifest.capabilities?.reminders
  if (reminders !== undefined) {
    if (typeof reminders !== 'object' || reminders === null) {
      errors.push('capabilities.reminders must be an object')
    } else {
      if (typeof reminders.plan !== 'function') errors.push('capabilities.reminders.plan is required')
      if (!Array.isArray(reminders.kinds) || reminders.kinds.length === 0) {
        errors.push('capabilities.reminders.kinds must list at least one kind')
      } else {
        const ids = new Set<string>()
        for (const kind of reminders.kinds) {
          const id = typeof kind?.id === 'string' ? kind.id : ''
          if (!REMINDER_KIND_PATTERN.test(id)) {
            errors.push(`capabilities.reminders.kinds: id must match ${REMINDER_KIND_PATTERN}: got "${id}"`)
          } else if (ids.has(id)) {
            errors.push(`capabilities.reminders.kinds: duplicate id "${id}"`)
          }
          ids.add(id)
          if (typeof kind?.label !== 'string' || kind.label.trim() === '') {
            errors.push(`capabilities.reminders.kinds: "${id}" needs a label`)
          }
        }
      }
    }
  }
  return errors
}

export function createModuleRegistry(): ModuleRegistry {
  const builtins = new Map<string, ModuleManifest>()
  let modules = new Map<string, ModuleManifest>()
  let snapshot: readonly ModuleManifest[] = []
  const listeners = new Set<() => void>()
  function changed() {
    snapshot = [...modules.values()]
    for (const listener of listeners) listener()
  }

  function add(target: Map<string, ModuleManifest>, manifest: ModuleManifest) {
    const errors = validateManifest(manifest)
    if (errors.length > 0) throw new Error(`invalid manifest for "${manifest.id ?? '?'}": ${errors.join('; ')}`)
    if (target.has(manifest.id)) throw new Error(`duplicate module id: ${manifest.id}`)
    for (const existing of target.values()) {
      if (existing.basePath === manifest.basePath) {
        throw new Error(`duplicate basePath "${manifest.basePath}" (${existing.id}, ${manifest.id})`)
      }
    }
    target.set(manifest.id, manifest)
  }

  return {
    register(manifest) {
      add(modules, manifest)
      builtins.set(manifest.id, manifest)
      changed()
    },
    replaceExtensions(manifests) {
      const next = new Map(builtins)
      for (const manifest of manifests) add(next, manifest)
      modules = next
      changed()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    snapshot() {
      return snapshot
    },
    getAll() {
      return [...modules.values()]
    },
    get(id) {
      return modules.get(id)
    },
    getByBasePath(basePath) {
      return [...modules.values()].find((m) => m.basePath === basePath)
    },
    getWidgets() {
      return [...modules.values()].map((module) => ({ module, widget: module.widget }))
    },
    getInsights() {
      return [...modules.values()].flatMap((module) => (module.insight ? [{ module, insight: module.insight }] : []))
    },
    getReminders() {
      return [...modules.values()].flatMap((module) =>
        module.capabilities?.reminders ? [{ module, reminders: module.capabilities.reminders }] : [],
      )
    },
  }
}

/** The app-wide registry. Modules register in src/modules/index.ts. */
export const registry = createModuleRegistry()
