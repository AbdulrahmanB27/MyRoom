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
  /**
   * The user's module order, by id — the dock, tiles, cards, simple mode's
   * sidebar, Home and the 1–9 keys all follow it (core/settings/moduleVisibility,
   * `inModuleOrder`). Unset or partial: the rest follow in registry order.
   */
  moduleOrder?: string[]
  /** Confetti when a task is completed or a habit checked off. Default on. */
  celebrations?: boolean
  /**
   * Extra edge space (CSS px) kept clear when the app is a wallpaper, on
   * top of the bars the host already reports — for docks and info strips
   * Windows doesn't know about. Zero everywhere by default. Since 0.1.17
   * for every screen without margins of its own (`screenMargins`).
   */
  wallpaperMargins?: WallpaperMargins
  /**
   * Each screen's own wallpaper margins, by the monitor key the desktop app
   * tells its page (core/desktop/hostProperties): what covers a screen's
   * edges is that screen's, and the room is shared by every screen of
   * every PC that shows it (core/settings/wallpaperMargins).
   */
  screenMargins?: Record<string, WallpaperMargins>
}

export interface WallpaperMargins {
  top: number
  right: number
  bottom: number
  left: number
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultShell: 'room',
  theme: 'light',
  celebrations: true,
  wallpaperMargins: { top: 0, right: 0, bottom: 0, left: 0 },
}

/** One settings record per scope: 'app' or 'module:<moduleId>'. */
export interface SettingsRecord extends BaseEntity {
  scope: string
  values: Record<string, unknown>
}
