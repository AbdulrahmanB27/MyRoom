import type { BaseEntity } from './entity'

export interface AppSettings {
  /** Hub landing shell on desktop; mobile always defaults to simple. */
  defaultShell: 'room' | 'simple'
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultShell: 'room',
}

/** One settings record per scope: 'app' or 'module:<moduleId>'. */
export interface SettingsRecord extends BaseEntity {
  scope: string
  values: Record<string, unknown>
}
