import type { ComponentType, CSSProperties } from 'react'
import type { StorageInterface } from './storage'
import type { PlannerSync } from './plannerSync'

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
  /** Optional two-way sync for items the user explicitly links to another service. */
  sync?: PlannerSync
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
  /**
   * How many of its things the module holds, and what to call that many:
   * all a 3D room writes on an object too small for the widget (the label
   * on its box of ideas).
   */
  roomCount?: (storage: StorageInterface) => Promise<{ count: number; label: string }>
  /**
   * Reminders: what the module has to say about the days ahead, for the
   * hub's reminders feature to raise as notifications (features/reminders,
   * docs/MODULE_CONTRACT.md → "Reminders").
   */
  reminders?: RemindersDefinition
}

/** One thing a module can remind about — one switch under Settings → Reminders. */
export interface ReminderKind {
  /** Unique within the module; the user's switch is kept by `<module id>.<id>`. */
  id: string
  /** What its switch says, e.g. 'Tasks to do today, in the morning'. */
  label: string
}

/**
 * One thing to say on a day. The module answers from its own data; when
 * it is raised — the morning's and the evening's hour, how long ahead of
 * a time — and whether at all is the user's (Settings → Reminders).
 *
 * - `morning`: a line of that day's one morning notification, which every
 *   module's lines share.
 * - `evening`: a notification of the module's own that evening.
 * - `time`: a notification ahead of a time of that day (an event's start):
 *   `time` is the moment itself, 'HH:MM'; `id` the item, so each of its
 *   times is raised once.
 *
 * `path` is where a click goes, relative to the module root ('event/abc');
 * absent, the module's home. A morning line has none: the notification is
 * the whole day's, and opens the dashboard.
 */
export type ModuleReminder =
  | { kind: string; when: 'morning'; day: string; text: string }
  | { kind: string; when: 'evening'; day: string; text: string; path?: string }
  | { kind: string; when: 'time'; day: string; time: string; id: string; title: string; text: string; path?: string }

export interface RemindersDefinition {
  /** Everything the module can remind about, each with its own switch. */
  kinds: ReminderKind[]
  /**
   * What there is to say on each of `days` (local 'YYYY-MM-DD', today
   * first), as the data stands now — of every kind: the feature leaves out
   * the ones switched off. Asked again whenever the data changes, so it
   * must only read.
   */
  plan: (storage: StorageInterface, days: string[]) => Promise<ModuleReminder[]>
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
