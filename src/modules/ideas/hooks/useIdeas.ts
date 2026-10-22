import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createIdeasService, type IdeaListOptions } from '../services/ideas.service'

export function useIdeasService() {
  const storage = useStorage()
  return useMemo(() => createIdeasService(storage), [storage])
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

/** Ideas changed outside a list's own refresh: every list on screen reloads. */
export function ideasChanged() {
  changes += 1
  for (const listener of listeners) listener()
}

/**
 * List of ideas for a view plus a refresh() to call after mutations.
 * Views remount on navigation, so data is also fresh per route. A refresh
 * or a new search keeps the cards on screen until the new list arrives —
 * the list never blinks to Loading, and a focused card action keeps focus.
 */
export function useIdeasList(options: IdeaListOptions) {
  const service = useIdeasService()
  const [version, setVersion] = useState(0)
  const external = useSyncExternalStore(subscribe, () => changes)
  const ideas = useAsyncValue(
    () => service.listIdeas(options),
    [
      service,
      version,
      external,
      options.view,
      options.search,
      options.category,
      options.tag,
      options.collectionId,
      options.sort,
    ],
    { keepPrevious: true },
  )
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { ideas, refresh, service }
}
