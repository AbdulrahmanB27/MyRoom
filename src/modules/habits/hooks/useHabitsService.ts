import { useMemo } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { createHabitsService } from '../services/habits.service'

export function useHabitsService() {
  const storage = useStorage()
  return useMemo(() => createHabitsService(storage), [storage])
}

/**
 * Changes with every data change on the change feed — another window's
 * write, or one made in a column standing beside this one (a habit ticked
 * in Today, shown in the Calendar beside it; core/storage/changeFeed): a
 * dependency for reads, which re-read with keepPrevious so a view follows in place.
 */
export function useHabitsRevision(): number {
  return useRemoteChanges((state) => state.data)
}
