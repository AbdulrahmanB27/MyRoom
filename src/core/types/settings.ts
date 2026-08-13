import type { BaseEntity } from './entity'

/**
 * light/dark pin the theme; auto follows the system preference;
 * daylight follows the clock — light by day, dark at night.
 */
export type ThemeMode = 'light' | 'dark' | 'auto' | 'daylight'

export interface AppSettings {
  /** Hub landing shell on desktop; mobile always defaults to simple. */
  defaultShell: 'room' | 'simple'
  theme: ThemeMode
  /** ISO timestamp of the last full backup export; unset = never. */
  lastBackupAt?: string
  /**
   * Module ids hidden from the hub (nav, hotspots, widgets, search,
   * quick add). Presentation only — data and standalone pages stay.
   */
  hiddenModules?: string[]
  /**
   * Explicit opt-ins for modules that ship `defaultEnabled: false`.
   * A default-off module is hidden until its id lands here.
   */
  shownModules?: string[]
  /** Confetti when a task is completed or a habit checked off. Default on. */
  celebrations?: boolean
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultShell: 'room',
  theme: 'light',
  celebrations: true,
}

/** One settings record per scope: 'app' or 'module:<moduleId>'. */
export interface SettingsRecord extends BaseEntity {
  scope: string
  values: Record<string, unknown>
}
