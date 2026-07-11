import type { ModuleManifest, WidgetDefinition } from '../types'

export interface RegisteredWidget {
  module: ModuleManifest
  widget: WidgetDefinition
}

export interface ModuleRegistry {
  register(manifest: ModuleManifest): void
  getAll(): ModuleManifest[]
  get(id: string): ModuleManifest | undefined
  getByBasePath(basePath: string): ModuleManifest | undefined
  getWidgets(): RegisteredWidget[]
}

const BASE_PATH_PATTERN = /^[a-z][a-z0-9-]*$/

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
  return errors
}

export function createModuleRegistry(): ModuleRegistry {
  const modules = new Map<string, ModuleManifest>()

  return {
    register(manifest) {
      const errors = validateManifest(manifest)
      if (errors.length > 0) {
        throw new Error(`invalid manifest for "${manifest.id ?? '?'}": ${errors.join('; ')}`)
      }
      if (modules.has(manifest.id)) {
        throw new Error(`duplicate module id: ${manifest.id}`)
      }
      for (const existing of modules.values()) {
        if (existing.basePath === manifest.basePath) {
          throw new Error(`duplicate basePath "${manifest.basePath}" (${existing.id}, ${manifest.id})`)
        }
      }
      modules.set(manifest.id, manifest)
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
  }
}

/** The app-wide registry. Modules register in src/modules/index.ts. */
export const registry = createModuleRegistry()
