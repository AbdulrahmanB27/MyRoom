import { DEFAULT_APP_SETTINGS, type AppSettings, type SettingsRecord, type StorageInterface } from '../types'

export const SETTINGS_COLLECTION = 'core.settings'

/**
 * One record per scope ('app' or 'module:<id>'), merged over defaults on
 * read so new settings keys never require a migration.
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
      await records.create({ scope, values })
    }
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
