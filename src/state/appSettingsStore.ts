import { create } from 'zustand'
import { createSettingsService } from '@/core/settings/settingsService'
import { DEFAULT_APP_SETTINGS, type AppSettings, type StorageInterface } from '@/core/types'

interface AppSettingsState {
  settings: AppSettings
  loaded: boolean
  load(storage: StorageInterface): Promise<void>
  update(storage: StorageInterface, values: Partial<AppSettings>): Promise<void>
}

/**
 * UI-facing mirror of app settings. Persistence still flows through the
 * settings service and the storage interface — this store never talks to
 * an adapter directly.
 */
export const useAppSettings = create<AppSettingsState>((set, get) => ({
  settings: { ...DEFAULT_APP_SETTINGS },
  loaded: false,
  async load(storage) {
    if (get().loaded) return
    const settings = await createSettingsService(storage).getAppSettings()
    set({ settings, loaded: true })
  },
  async update(storage, values) {
    const settings = { ...get().settings, ...values }
    set({ settings })
    await createSettingsService(storage).updateAppSettings(values)
  },
}))
