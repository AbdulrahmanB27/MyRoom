import { useEffect, useRef } from 'react'
import { announceSettingsChange, useRemoteChanges } from '../storage/changeFeed'
import { DEFAULT_APP_SETTINGS, type AppSettings, type SettingsRecord, type StorageInterface } from '../types'

export const SETTINGS_COLLECTION = 'core.settings'

/**
 * Keep a store in step with app settings: `apply` runs once storage is
 * up and again whenever another window on this origin saves settings
 * (see changeFeed.ts). `apply` must be a stable, module-level function.
 */
export function useAppSettingsMirror(
  storage: StorageInterface,
  apply: (settings: AppSettings) => void,
  { changesOnly = false } = {},
): void {
  const revision = useRemoteChanges((state) => state.settings)
  const seen = useRef(revision)
  useEffect(() => {
    // changesOnly: skip the mount, react only to a revision that moved.
    if (changesOnly && seen.current === revision) return
    seen.current = revision
    let cancelled = false
    void createSettingsService(storage)
      .getAppSettings()
      .then((settings) => {
        if (!cancelled) apply(settings)
      })
    return () => {
      cancelled = true
    }
  }, [storage, apply, changesOnly, revision])
}

/**
 * One record per scope ('app' or 'module:<id>'), merged over defaults on
 * read so new settings keys never require a migration. Records created
 * since 2026-10 use the scope as their id; older ones keep a UUID, which
 * is why lookup goes by the scope field.
 */
export function createSettingsService(storage: StorageInterface) {
  const records = storage.store<SettingsRecord>(SETTINGS_COLLECTION)

  async function recordFor(scope: string): Promise<SettingsRecord | undefined> {
    const matches = await records.list({ filter: { scope } })
    return matches[0]
  }

  async function read(scope: string, defaults: Record<string, unknown>): Promise<Record<string, unknown>> {
    const record = await recordFor(scope)
    return { ...defaults, ...(record?.values ?? {}) }
  }

  async function write(scope: string, values: Record<string, unknown>): Promise<void> {
    const record = await recordFor(scope)
    if (record) {
      await records.update(record.id, { values: { ...record.values, ...values } })
    } else {
      // The scope is the id: two windows creating it at once write one record, not two.
      await records.create({ scope, values }, { id: scope })
    }
    // Every scope: the room's config and module settings matter to the
    // wallpaper as much as app settings do.
    announceSettingsChange()
  }

  return {
    /** Generic scoped access for shell-level config (e.g. scope 'room'). */
    getScoped: read,
    updateScoped: write,

    async getAppSettings(): Promise<AppSettings> {
      return (await read('app', { ...DEFAULT_APP_SETTINGS })) as unknown as AppSettings
    },
    async updateAppSettings(values: Partial<AppSettings>): Promise<void> {
      await write('app', values)
    },
    async getModuleSettings(moduleId: string, defaults: Record<string, unknown>): Promise<Record<string, unknown>> {
      return read(`module:${moduleId}`, defaults)
    },
    async updateModuleSettings(moduleId: string, values: Record<string, unknown>): Promise<void> {
      await write(`module:${moduleId}`, values)
    },
  }
}
