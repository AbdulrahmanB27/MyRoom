import { useEffect } from 'react'
import { create } from 'zustand'
import { createSettingsService } from './settingsService'
import type { StorageInterface } from '../types'

/**
 * Which modules the hub currently shows. Mirrors the persisted
 * `AppSettings.hiddenModules` so every hub surface (nav, hotspots,
 * widgets, search, quick add) filters synchronously. Hiding is
 * presentation only: routes stay mounted (deep links keep working),
 * data is untouched, and standalone pages are never affected.
 */
interface ModuleVisibilityState {
  hiddenModules: string[]
  setHiddenModules: (ids: string[]) => void
}

export const useModuleVisibility = create<ModuleVisibilityState>((set) => ({
  hiddenModules: [],
  setHiddenModules: (ids) => set({ hiddenModules: ids }),
}))

/** Loads the persisted list once storage is up; mounted by RuntimeProvider. */
export function useModuleVisibilityController(storage: StorageInterface): void {
  useEffect(() => {
    let cancelled = false
    void createSettingsService(storage)
      .getAppSettings()
      .then((settings) => {
        if (!cancelled) useModuleVisibility.getState().setHiddenModules(settings.hiddenModules ?? [])
      })
    return () => {
      cancelled = true
    }
  }, [storage])
}
