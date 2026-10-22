import { useCallback, useMemo, useState } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createIdeasService, type IdeaListOptions } from '../services/ideas.service'

export function useIdeasService() {
  const storage = useStorage()
  return useMemo(() => createIdeasService(storage), [storage])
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
  const ideas = useAsyncValue(
    () => service.listIdeas(options),
    [service, version, options.view, options.search, options.category, options.tag, options.collectionId, options.sort],
    { keepPrevious: true },
  )
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { ideas, refresh, service }
}
