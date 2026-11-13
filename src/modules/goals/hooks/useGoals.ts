import { useMemo } from 'react'
import { create } from 'zustand'
import { clearDraft } from '@/core/drafts/draftStore'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { confirmAction } from '@/design/dialogs'
import { showToast } from '@/design/toasts'
import { createGoalsService, type GoalsService } from '../services/goals.service'
import type { Goal } from '../schema'

export function useGoalsService() {
  const storage = useStorage()
  return useMemo(() => createGoalsService(storage), [storage])
}

/**
 * Bumped after any change to goals: every Goals view on screen reloads in
 * place. A toast's Undo can arrive after the view that offered it has gone
 * (archive a goal, land on Active, then Undo; complete one, switch to
 * Completed, then Undo), so the views listen here, not to a refresh of their own.
 * So does every data change on the change feed — another window's write, or
 * one made in a column standing beside (core/storage/changeFeed).
 */
const useRevision = create<{ revision: number }>()(() => ({ revision: 0 }))

export function useGoalsRevision(): string {
  const revision = useRevision((state) => state.revision)
  const data = useRemoteChanges((state) => state.data)
  return `${revision}.${data}`
}

export function goalsChanged(): void {
  useRevision.setState((state) => ({ revision: state.revision + 1 }))
}

/** A goal's title as a toast quotes it: whole when short, clipped when it would fill the pill. */
export function quoteTitle(title: string): string {
  return `“${title.length > 48 ? `${title.slice(0, 46).trimEnd()}…` : title}”`
}

/** Reached: off Active and onto Completed — with a moment to take it back. */
export async function completeGoal(service: GoalsService, goal: Goal): Promise<void> {
  await service.setGoalStatus(goal.id, 'completed')
  goalsChanged()
  showToast({
    message: `Completed ${quoteTitle(goal.title)}`,
    action: { label: 'Undo', run: () => service.setGoalStatus(goal.id, 'active').then(goalsChanged) },
  })
}

/**
 * Delete, asked once, wherever a goal is — a card, its page, Archived: by
 * name, and saying how many steps go with it. True when it is gone.
 */
export async function deleteGoalAsked(service: GoalsService, goal: Goal, stepCount: number): Promise<boolean> {
  const counted = stepCount === 1 ? 'Its 1 step goes' : `Its ${stepCount} steps go`
  const steps = stepCount > 0 ? `${counted} with it. ` : ''
  const yes = await confirmAction({
    title: `Delete ${quoteTitle(goal.title)}?`,
    message: `${steps}This can't be undone.`,
    confirmLabel: 'Delete',
    tone: 'danger',
  })
  if (!yes) return false
  await service.deleteGoal(goal.id)
  clearDraft(`goals.goal.${goal.id}`) // an edit left unsaved goes with it
  goalsChanged()
  return true
}
