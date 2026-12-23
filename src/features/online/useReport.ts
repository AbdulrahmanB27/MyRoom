import { useCallback, useEffect, useRef, useState } from 'react'

/** Long enough to close an overlay and come back to it without asking the provider again. */
const FRESH_MS = 10 * 60_000
const recent = new Map<string, { value: unknown; time: number }>()

interface State<T> { key: string; value?: T; time?: number; error?: string }

/**
 * A report from a provider: asked for when it is opened or its key changes,
 * kept in this window's memory for ten minutes, never on disk. A key of ''
 * asks for nothing. `loaded` runs once for each answer that came over the network.
 */
export function useReport<T>(key: string, load: () => Promise<T>, loaded?: (value: T) => void) {
  const [state, setState] = useState<State<T>>({ key: '' })
  const latest = useRef({ key, load, loaded })
  useEffect(() => { latest.current = { key, load, loaded } })

  const ask = useCallback(async (wanted: string, force: boolean) => {
    const kept = recent.get(wanted)
    if (!force && kept && Date.now() - kept.time < FRESH_MS) {
      setState({ key: wanted, value: kept.value as T, time: kept.time })
      return
    }
    setState((old) => old.key === wanted ? { ...old, error: undefined, time: undefined } : { key: wanted })
    const { load: request, loaded: done } = latest.current
    try {
      const value = await request()
      const time = Date.now()
      recent.set(wanted, { value, time })
      if (recent.size > 40) recent.delete(recent.keys().next().value!)
      done?.(value)
      if (latest.current.key === wanted) setState({ key: wanted, value, time })
    } catch (reason) {
      if (latest.current.key === wanted) {
        setState((old) => ({ ...old, error: reason instanceof Error ? reason.message : 'Could not load this report.' }))
      }
    }
  }, [])

  useEffect(() => { if (key) void ask(key, false) }, [key, ask])

  const mine = state.key === key ? state : undefined
  return {
    value: mine?.value, error: mine?.error, time: mine?.time,
    busy: !!key && !mine?.error && !mine?.time,
    refresh: () => { if (key) void ask(key, true) },
  }
}
