import { useEffect } from 'react'
import { createSettingsService, useAppSettingsMirror } from '../settings/settingsService'
import { daylightTheme } from './daylight'
import { useThemeStore, type AppliedTheme } from './themeStore'
import type { AppSettings, StorageInterface, ThemeMode } from '../types'

export function resolveThemeMode(mode: ThemeMode, now: Date = new Date()): AppliedTheme {
  if (mode === 'light' || mode === 'dark') return mode
  if (mode === 'auto') return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  return daylightTheme(now)
}

/**
 * Owns the <html data-theme> attribute. Mounted once per shell (via
 * RuntimeProvider): loads the chosen mode from app settings, re-resolves
 * when the system preference or the clock changes, and mirrors the
 * result to localStorage purely as a boot hint against theme flash —
 * the setting itself lives in real storage.
 */
const applyTheme = (settings: AppSettings) => useThemeStore.getState().setMode(settings.theme)

export function useThemeController(storage: StorageInterface): void {
  const mode = useThemeStore((state) => state.mode)

  useEffect(() => {
    if (useThemeStore.getState().mode !== null) return
    void createSettingsService(storage)
      .getAppSettings()
      .then((settings) => useThemeStore.getState().setMode(settings.theme))
  }, [storage])
  // Follow a theme picked in a sibling window (the desktop app's window
  // while this is the wallpaper). Changes only: the read above (or an
  // earlier shell's) already set the mode at boot.
  useAppSettingsMirror(storage, applyTheme, { changesOnly: true })

  useEffect(() => {
    if (!mode) return
    const apply = () => {
      const applied = resolveThemeMode(mode)
      document.documentElement.dataset.theme = applied
      document.documentElement.style.colorScheme = applied
      try {
        localStorage.setItem('myroom-theme', applied)
      } catch {
        // Boot hint only — losing it just means a brief flash next load.
      }
      useThemeStore.getState().setApplied(applied)
    }
    apply()
    if (mode === 'auto') {
      const media = window.matchMedia('(prefers-color-scheme: dark)')
      media.addEventListener('change', apply)
      return () => media.removeEventListener('change', apply)
    }
    if (mode === 'daylight') {
      const timer = window.setInterval(apply, 60_000)
      return () => window.clearInterval(timer)
    }
  }, [mode])
}
