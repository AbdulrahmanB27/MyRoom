import { useEffect, useState } from 'react'
import type { WeatherKind } from './WeatherLayer'

// Open-Meteo WMO weather codes.
const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99])
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86])
const REFRESH_MS = 15 * 60 * 1000

/**
 * Real local weather for weatherMode 'auto': polls Open-Meteo (free, no
 * key, no account) every 15 minutes for the current condition at the
 * configured coordinates. Disabled, missing, or unreachable → no effect;
 * the room never depends on the network.
 */
export function useAutoWeather(enabled: boolean, lat?: number, lon?: number): WeatherKind | undefined {
  const [kind, setKind] = useState<WeatherKind | undefined>(undefined)

  useEffect(() => {
    if (!enabled || lat === undefined || lon === undefined || Number.isNaN(lat) || Number.isNaN(lon)) {
      setKind(undefined)
      return
    }
    let cancelled = false
    async function check() {
      try {
        const response = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code`,
        )
        const body = (await response.json()) as { current?: { weather_code?: number } }
        const code = body.current?.weather_code
        if (cancelled) return
        setKind(
          code !== undefined && RAIN_CODES.has(code)
            ? 'rain'
            : code !== undefined && SNOW_CODES.has(code)
              ? 'snow'
              : undefined,
        )
      } catch {
        if (!cancelled) setKind(undefined)
      }
    }
    void check()
    const timer = setInterval(() => void check(), REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [enabled, lat, lon])

  return kind
}
