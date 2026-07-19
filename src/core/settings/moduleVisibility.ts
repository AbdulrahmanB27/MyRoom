import { useEffect } from 'react'
import { create } from 'zustand'
import { registry } from '../registry/registry'
import { createSettingsService } from './settingsService'
import type { AppSettings, StorageInterface } from '../types'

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

/**
 * The list every hub surface actually filters by: modules the user hid,
 * plus default-off modules (`defaultEnabled: false`) the user hasn't
 * opted into via `shownModules`.
 */
export function effectiveHiddenModules(
  settings: Pick<AppSettings, 'hiddenModules' | 'shownModules'>,
  manifests: { id: string; defaultEnabled?: boolean }[],
): string[] {
  const hidden = new Set(settings.hiddenModules ?? [])
  const shown = new Set(settings.shownModules ?? [])
  for (const manifest of manifests) {
    if (manifest.defaultEnabled === false && !shown.has(manifest.id)) hidden.add(manifest.id)
  }
  return [...hidden]
}

/** Loads the persisted list once storage is up; mounted by RuntimeProvider. */
export function useModuleVisibilityController(storage: StorageInterface): void {
  useEffect(() => {
    let cancelled = false
    void createSettingsService(storage)
      .getAppSettings()
      .then((settings) => {
        if (cancelled) return
        useModuleVisibility.getState().setHiddenModules(effectiveHiddenModules(settings, registry.getAll()))
      })
    return () => {
      cancelled = true
    }
  }, [storage])
}
