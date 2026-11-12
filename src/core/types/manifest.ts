import type { ComponentType, CSSProperties } from 'react'
import type { StorageInterface } from './storage'

/** Icon components (e.g. lucide) accept at least these presentation props. */
export type IconComponent = ComponentType<{ className?: string; style?: CSSProperties }>

/** One searchable/linkable item a module exposes to the hub. */
export interface ModuleItemRef {
  id: string
  /** Entity type inside the module, e.g. 'idea', 'task', 'project'. */
  type: string
  title: string
  subtitle?: string
  /** Path relative to the module root, e.g. 'idea/abc123'. */
  path: string
}

/**
 * Optional hub capabilities. Modules implement these with their own
 * services; the hub discovers them through the registry. Standalone
 * mode never needs them — they are enhancements, not requirements.
 */
export interface ModuleCapabilities {
  /** Full-text search over the module's items. */
  search?: (storage: StorageInterface, text: string) => Promise<ModuleItemRef[]>
  /** Resolve one item (for showing the far end of a cross-module link). */
  resolveItem?: (storage: StorageInterface, type: string, id: string) => Promise<ModuleItemRef | undefined>
  /** Global quick add: capture one line of text into the module. */
  quickAdd?: {
    placeholder: string
    add: (storage: StorageInterface, text: string) => Promise<void>
  }
  /**
   * Room reactivity: a live CSS color for the module's hotspot glow —
   * e.g. Habits tints its hotspot with today's day color. Undefined
   * means "nothing to show"; the hotspot falls back to its accent.
   */
  roomGlow?: (storage: StorageInterface) => Promise<string | undefined>
  /**
   * Room reactivity: live text rendered on the wallpaper inside the
   * module's hotspot — e.g. Quotes pins the board quote to the quote
   * board. Undefined means "nothing to show".
   */
  roomCard?: (storage: StorageInterface) => Promise<RoomCardContent | undefined>
}

/** What a roomCard-capable module pins onto its hotspot. */
export interface RoomCardContent {
  text: string
  attribution?: string
}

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

/**
 * A module's own stats panel for simple mode's dashboard: its charts and
 * numbers, drawn by the module from its own data. The hub only places it
 * (a hidden module's insight is left out, as its widget is).
 */
export interface InsightDefinition {
  /** The panel's heading, e.g. 'Habits this month'. */
  title: string
  /** Renders the panel's content; the hub draws the panel and its title around it. */
  Component: ComponentType
  /** Columns it spans in the dashboard's grid: 1 (default) or 2 for a wide chart. */
  span?: 1 | 2
  /**
   * The module's one key number for the dashboard's top row ('3 due
   * today', 'Streak 12 days'): a StatTile from `@/design/charts`, drawn
   * from the module's own data. Optional — a module without one is
   * simply not in the row.
   */
  Stat?: ComponentType
}

/**
 * A module's full-screen view (see `ModuleManifest.fullView`). `Component`
 * renders inside the module's own router context at its base path, so its
 * links and hooks work as in any of its views; it reads its data through
 * the module's hooks. `minWidth` (px, default 1100) is the width below
 * which the shell falls back to the module's normal view.
 */
export interface FullViewDefinition {
  Component: ComponentType
  minWidth?: number
}

/** One user-editable setting; the settings surface renders from these. */
export interface ModuleSettingField {
  key: string
  label: string
  description?: string
  kind: 'select' | 'toggle'
  /** Required when kind is 'select'. */
  options?: { value: string; label: string }[]
}

export interface ModuleSettingsDefinition {
  defaults: Record<string, unknown>
  /**
   * Only declare fields the module actually honors — a settings row
   * that does nothing is worse than no row.
   */
  fields?: ModuleSettingField[]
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
  /**
   * When false, the hub hides this module until the user opts in from
   * Settings (recorded in `AppSettings.shownModules`). Presentation
   * only — routes, data, and standalone pages are unaffected.
   * Undefined means enabled.
   */
  defaultEnabled?: boolean
  /** URL segment: /{basePath} standalone, /simple/{basePath} in the hub. */
  basePath: string
  /** Storage collections this module owns, namespaced: 'ideas.ideas'. */
  collections: string[]
  navItems: ModuleNavItem[]
  /**
   * Optional: the sections that can stand side by side, as columns, when
   * the module is opened full screen and the width allows — navItems
   * paths, in order, at least two: Tasks' ['today', 'later']. The shell
   * decides how many fit; without it the module shows one section at a
   * time (docs/MODULE_CONTRACT.md → "Wide sections").
   */
  wideSections?: string[]
  /**
   * Optional: the module's full-screen view — its own dashboard. When the
   * room's overlay goes full screen and the width allows, the shell shows
   * this at the module's home instead of one tab: the module composes its
   * sections and numbers into one page that uses the room (Tasks: Today
   * large, Later, what's overdue, folders and its chart around it). Tabs
   * stay for everything else (docs/MODULE_CONTRACT.md → "Full view").
   */
  fullView?: FullViewDefinition
  /** Module root view; renders the module's own subviews. */
  View: ComponentType
  widget: WidgetDefinition
  /** Optional: the module's stats panel for simple mode's dashboard. */
  insight?: InsightDefinition
  settings: ModuleSettingsDefinition
  capabilities?: ModuleCapabilities
}
