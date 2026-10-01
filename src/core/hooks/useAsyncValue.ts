import { useEffect, useState, type DependencyList } from 'react'

/**
 * Loads an async value and re-loads when deps change. Returns undefined
 * while loading — or, with `keepPrevious`, the last value until the new
 * one arrives, so a refresh after a save doesn't unmount the form being
 * typed in (and take its focus). Callers pass deps explicitly, like
 * useEffect.
 */
export function useAsyncValue<T>(
  load: () => Promise<T>,
  deps: DependencyList,
  { keepPrevious = false }: { keepPrevious?: boolean } = {},
): T | undefined {
  const [value, setValue] = useState<T>()
  useEffect(() => {
    let cancelled = false
    if (!keepPrevious) setValue(undefined)
    load().then((result) => {
      if (!cancelled) setValue(result)
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return value
}
