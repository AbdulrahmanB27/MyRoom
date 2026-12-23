import { useMemo } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { watchCollections, watchlist } from './watchlist'

export function useWatchlist(provider: keyof typeof watchCollections) {
  const storage = useStorage()
  const list = useMemo(() => watchlist(storage, watchCollections[provider]), [storage, provider])
  const changed = useRemoteChanges((state) => state.data)
  const tracked = useAsyncValue(() => list.list().catch(() => []), [list, changed], { keepPrevious: true })
  return { list, tracked: tracked ?? [] }
}

export function useWatchWidget(provider: keyof typeof watchCollections) {
  const storage = useStorage()
  return useWidgetValue(() => watchlist(storage, watchCollections[provider]).list().catch(() => []), [storage, provider])
}
