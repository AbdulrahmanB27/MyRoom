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
      useWeOverrides.getState().setHosted()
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

      // Room style: the illustrated room or clear mode ('app' = the room's own setting).
      const roomStyle = properties.roomstyle?.value
      if (typeof roomStyle === 'string') {
        useWeOverrides
          .getState()
          .setBackground(roomStyle === 'room' || roomStyle === 'clear' ? roomStyle : undefined)
      }
      // Pushed only by the desktop app, and only when its layer really is
      // see-through: the desktop's own wallpaper is behind the page.
      const seeThrough = properties.seethrough?.value
      if (typeof seeThrough === 'boolean') useWeOverrides.getState().setSeeThrough(seeThrough)
      // Also only from the desktop app: which monitor this layer is on, so
      // each screen can keep widget cards of its own.
      const monitorKey = properties.monitorkey?.value
      if (typeof monitorKey === 'string') useWeOverrides.getState().setMonitor({ key: monitorKey || undefined })
      const monitorName = properties.monitorname?.value
      if (typeof monitorName === 'string') useWeOverrides.getState().setMonitor({ name: monitorName || undefined })

      const showClock = properties.showclock?.value
      if (typeof showClock === 'boolean') useWeOverrides.getState().setShowClock(showClock)

      const weatherMode = properties.weathermode?.value
      if (typeof weatherMode === 'string') {
        const modes = ['off', 'rain', 'snow', 'thunder', 'cloudy', 'sunny', 'auto'] as const
        useWeOverrides
          .getState()
          .setWeatherMode(
            (modes as readonly string[]).includes(weatherMode)
              ? (weatherMode as (typeof modes)[number])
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

      // 'reduced' (the desktop app on battery) quiets weather and glows,
      // exactly like the OS reduced-motion preference; 'full' restores.
      const performance = properties.performance?.value
      if (performance === 'reduced') document.documentElement.dataset.motion = 'reduced'
      else if (performance === 'full') delete document.documentElement.dataset.motion

      // WE's panel offers top/bottom; the desktop app pushes all four sides.
      const inset = (name: string) => {
        const value = properties[name]?.value
        return typeof value === 'number' ? value : undefined
      }
      const insets = { top: inset('insettop'), right: inset('insetright'), bottom: inset('insetbottom'), left: inset('insetleft') }
      if (Object.values(insets).some((value) => value !== undefined)) useWeOverrides.getState().setInsets(insets)
    }

    // Catch up on everything WE pushed before the app booted, then listen.
    const buffered = (window as { __weProperties?: WeProperties }).__weProperties
    if (buffered && Object.keys(buffered).length > 0) apply(buffered)
    const onPush = (event: Event) => apply((event as CustomEvent<WeProperties>).detail ?? {})
    window.addEventListener('we-properties', onPush)
    return () => window.removeEventListener('we-properties', onPush)
  }, [storage])
}
