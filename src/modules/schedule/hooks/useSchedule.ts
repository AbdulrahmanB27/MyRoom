import { useMemo } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { createScheduleService } from '../services/schedule.service'

export function useScheduleService() {
  const storage = useStorage()
  return useMemo(() => createScheduleService(storage), [storage])
}

/**
 * Changes with every data change on the change feed — another window's
 * write, or one made in a column standing beside this one (hours painted in
 * Day, shown in the Week beside it; core/storage/changeFeed): a dependency
 * for reads, which re-read with keepPrevious so a view follows in place.
 */
export function useScheduleRevision(): number {
  return useRemoteChanges((state) => state.data)
}
