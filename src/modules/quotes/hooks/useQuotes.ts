import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createQuotesService } from '../services/quotes.service'

export function useQuotesService() {
  const storage = useStorage()
  return useMemo(() => createQuotesService(storage), [storage])
}

// A change made where no list can refresh itself — an Undo in a toast, which may
// run after the page that showed it has gone back to a list — reaches every
// mounted list through this.
let changes = 0
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Quotes changed outside a list's own refresh: every list on screen reloads. */
export function quotesChanged() {
  changes += 1
  for (const listener of listeners) listener()
}

/**
 * When a list's loads should run again: after its own `refresh()` and after
 * `quotesChanged()`. Put `revision` in the loads' deps (with `keepPrevious`,
 * so the cards stay on screen while they reload).
 */
export function useQuotesRevision() {
  const [version, setVersion] = useState(0)
  const external = useSyncExternalStore(subscribe, () => changes)
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { revision: `${version}.${external}`, refresh }
}
