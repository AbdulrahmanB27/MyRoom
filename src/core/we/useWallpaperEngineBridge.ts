import { useEffect } from 'react'
import { createSettingsService } from '../settings/settingsService'
import { useThemeStore } from '../theme/themeStore'
import { useWeOverrides } from './weOverrides'
import type { StorageInterface, ThemeMode } from '../types'

interface WeProperty {
  value?: unknown
}
type WeProperties = Record<string, WeProperty | undefined>

const MODULE_TOGGLES: Record<string, string> = {
  showideas: 'ideas',
  showhabits: 'habits',
  showtasks: 'tasks',
  showgoals: 'goals',
  showquotes: 'quotes',
}
const THEME_MODES: ThemeMode[] = ['light', 'dark', 'auto', 'daylight']

/**
 * Consumes Wallpaper Engine property pushes forwarded by public/boot.js.
 * Theme picks flow through the theme store only (not persisted — WE
 * re-pushes each boot; 'app' hands control back to the stored setting);
 * module toggles and artwork choice land in the transient overrides
 * store that the room shell reads. Inert outside Wallpaper Engine.
 */
export function useWallpaperEngineBridge(storage: StorageInterface): void {
  useEffect(() => {
    function apply(properties: WeProperties) {
      const theme = properties.thememode?.value
      if (typeof theme === 'string') {
        if (THEME_MODES.includes(theme as ThemeMode)) {
          useThemeStore.getState().setMode(theme as ThemeMode)
        } else {
          // 'app' — hand control back to the stored preference.
          void createSettingsService(storage)
            .getAppSettings()
            .then((settings) => useThemeStore.getState().setMode(settings.theme))
        }
      }

      const artwork = properties.wallpaperchoice?.value
      if (typeof artwork === 'string') {
        useWeOverrides.getState().setWallpaperId(artwork === 'app' ? undefined : artwork)
      }

      for (const [key, moduleId] of Object.entries(MODULE_TOGGLES)) {
        const value = properties[key]?.value
        if (typeof value === 'boolean') useWeOverrides.getState().setModuleHidden(moduleId, !value)
      }

      const showClock = properties.showclock?.value
      if (typeof showClock === 'boolean') useWeOverrides.getState().setShowClock(showClock)

      const showCards = properties.showcards?.value
      if (typeof showCards === 'boolean') useWeOverrides.getState().setShowCards(showCards)

      const weatherMode = properties.weathermode?.value
      if (typeof weatherMode === 'string') {
        useWeOverrides
          .getState()
          .setWeatherMode(
            weatherMode === 'off' || weatherMode === 'rain' || weatherMode === 'snow' || weatherMode === 'auto'
              ? weatherMode
              : undefined, // 'app' — hand control back to the room setting
          )
      }
      const weatherLat = properties.weatherlat?.value
      if (typeof weatherLat === 'string') {
        const parsed = Number(weatherLat)
        useWeOverrides.getState().setWeatherCoords({ lat: weatherLat.trim() === '' || Number.isNaN(parsed) ? undefined : parsed })
      }
      const weatherLon = properties.weatherlon?.value
      if (typeof weatherLon === 'string') {
        const parsed = Number(weatherLon)
        useWeOverrides.getState().setWeatherCoords({ lon: weatherLon.trim() === '' || Number.isNaN(parsed) ? undefined : parsed })
      }

      const insetTop = properties.insettop?.value
      const insetBottom = properties.insetbottom?.value
      if (typeof insetTop === 'number' || typeof insetBottom === 'number') {
        useWeOverrides.getState().setInsets({
          top: typeof insetTop === 'number' ? insetTop : undefined,
          bottom: typeof insetBottom === 'number' ? insetBottom : undefined,
        })
      }
    }

    // Catch up on everything WE pushed before the app booted, then listen.
    const buffered = (window as { __weProperties?: WeProperties }).__weProperties
    if (buffered && Object.keys(buffered).length > 0) apply(buffered)
    const onPush = (event: Event) => apply((event as CustomEvent<WeProperties>).detail ?? {})
    window.addEventListener('we-properties', onPush)
    return () => window.removeEventListener('we-properties', onPush)
  }, [storage])
}
