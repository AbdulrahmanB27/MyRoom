import { useEffect, useState, type DependencyList } from 'react'

/**
 * Loads an async value and re-loads when deps change. Returns undefined
 * while loading. Callers pass deps explicitly, like useEffect.
 */
export function useAsyncValue<T>(load: () => Promise<T>, deps: DependencyList): T | undefined {
  const [value, setValue] = useState<T>()
  useEffect(() => {
    let cancelled = false
    setValue(undefined)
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
