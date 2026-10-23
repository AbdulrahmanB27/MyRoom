import { useMemo } from 'react'
import { create } from 'zustand'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { createGoalsService } from '../services/goals.service'

export function useGoalsService() {
  const storage = useStorage()
  return useMemo(() => createGoalsService(storage), [storage])
}

/**
 * Bumped after any change to goals: every Goals view on screen reloads in
 * place. A toast's Undo can arrive after the view that offered it has gone
 * (archive a goal, land on Active, then Undo; complete one, switch to
 * Completed, then Undo), so the views listen here, not to a refresh of their own.
 */
const useRevision = create<{ revision: number }>()(() => ({ revision: 0 }))

export function useGoalsRevision(): number {
  return useRevision((state) => state.revision)
}

export function goalsChanged(): void {
  useRevision.setState((state) => ({ revision: state.revision + 1 }))
}

/** A goal's title as a toast quotes it: whole when short, clipped when it would fill the pill. */
export function quoteTitle(title: string): string {
  return `“${title.length > 48 ? `${title.slice(0, 46).trimEnd()}…` : title}”`
}
