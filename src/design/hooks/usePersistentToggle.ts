import { useCallback, useState } from 'react'

const PREFIX = 'myroom-toggle:'

function read(key: string | undefined, fallback: boolean): boolean {
  if (!key) return fallback
  try {
    const stored = window.localStorage.getItem(PREFIX + key)
    return stored === null ? fallback : stored === '1'
  } catch {
    // Storage can be blocked (a private window, a locked-down host): the default it is.
    return fallback
  }
}

function write(key: string | undefined, value: boolean) {
  if (!key) return
  try {
    window.localStorage.setItem(PREFIX + key, value ? '1' : '0')
  } catch {
    // Not remembered this time; the toggle still works.
  }
}

/**
 * An on/off view preference remembered on this device — a folder left
 * open or folded, a panel collapsed. It is how this screen is arranged,
 * not data: it lives in localStorage (never the storage interface), isn't
 * exported or synced, and a device that can't store it just starts from
 * `initial`. `key` names it ('tasks.folder.work'); without one nothing is
 * remembered. The setter takes a value, or toggles with none.
 */
export function usePersistentToggle(key: string | undefined, initial: boolean): [boolean, (next?: boolean) => void] {
  const [state, setState] = useState(() => ({ key, value: read(key, initial) }))
  // A different key is a different preference: read it, rather than carry this one's over.
  const current = state.key === key ? state : { key, value: read(key, initial) }
  if (current !== state) setState(current)

  const set = useCallback(
    (next?: boolean) => {
      setState((previous) => {
        const base = previous.key === key ? previous.value : read(key, initial)
        const value = next ?? !base
        write(key, value)
        return { key, value }
      })
    },
    [key, initial],
  )
  return [current.value, set]
}
