import { useEffect, useState } from 'react'
import type { WeatherKind } from './WeatherLayer'

// Open-Meteo WMO weather codes.
const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82])
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86])
const THUNDER_CODES = new Set([95, 96, 99])
const CLOUD_CODES = new Set([1, 2, 3, 45, 48])
const REFRESH_MS = 15 * 60 * 1000

function kindFor(code: number | undefined): WeatherKind | undefined {
  if (code === undefined) return undefined
  if (THUNDER_CODES.has(code)) return 'thunder'
  if (RAIN_CODES.has(code)) return 'rain'
  if (SNOW_CODES.has(code)) return 'snow'
  if (CLOUD_CODES.has(code)) return 'cloudy'
  if (code === 0) return 'sunny'
  return undefined
}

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
        if (cancelled) return
        setKind(kindFor(body.current?.weather_code))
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
