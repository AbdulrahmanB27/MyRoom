import type { ComponentType, CSSProperties } from 'react'

/** Icon components (e.g. lucide) accept at least these presentation props. */
export type IconComponent = ComponentType<{ className?: string; style?: CSSProperties }>

export interface ModuleNavItem {
  id: string
  label: string
  /** Path relative to the module root, '' for the home view. */
  path: string
}

export type WidgetSize = 'small' | 'medium' | 'large'

export interface WidgetDefinition {
  title: string
  size: WidgetSize
  /** Which room object represents this module, e.g. 'file-cabinet'. */
  roomSlot: string
  /** Preview content rendered inside the shared WidgetShell. */
  Component: ComponentType
}

export interface ModuleSettingsDefinition {
  defaults: Record<string, unknown>
}

/**
 * The manifest is how a module declares itself to the platform
 * (see docs/MODULE_CONTRACT.md). Shells and the registry know modules
 * only through this shape — never through hardcoded assumptions.
 */
export interface ModuleManifest {
  id: string
  name: string
  version: string
  description: string
  icon: IconComponent
  /** CSS color reference, e.g. 'var(--color-ideas)'. */
  accentColor: string
  category: string
  supportsStandalone: boolean
  supportsHub: boolean
  /** URL segment: /{basePath} standalone, /simple/{basePath} in the hub. */
  basePath: string
  /** Storage collections this module owns, namespaced: 'ideas.ideas'. */
  collections: string[]
  navItems: ModuleNavItem[]
  /** Module root view; renders the module's own subviews. */
  View: ComponentType
  widget: WidgetDefinition
  settings: ModuleSettingsDefinition
}
