import type { CreateInput, StorageInterface } from '@/core/types'
import { GOALS_COLLECTION, MILESTONES_COLLECTION, type Goal, type Milestone } from '../schema'

/** Translates Goals needs into shared storage calls. No business rules. */
export function createGoalsRepository(storage: StorageInterface) {
  const goals = storage.store<Goal>(GOALS_COLLECTION)
  const milestones = storage.store<Milestone>(MILESTONES_COLLECTION)

  return {
    listGoals: (includeArchived = false) =>
      goals.list({ includeArchived, sortBy: 'createdAt', sortDir: 'asc' }),
    getGoal: (id: string) => goals.getById(id),
    createGoal: (input: CreateInput<Goal>) => goals.create(input),
    updateGoal: (id: string, patch: Partial<Omit<Goal, 'id' | 'userId' | 'createdAt'>>) => goals.update(id, patch),
    archiveGoal: (id: string, archived = true, archivedAt?: string) => goals.archive(id, archived, archivedAt),
    deleteGoal: (id: string) => goals.delete(id),

    listMilestones: async (goalId: string) =>
      (await milestones.list({ filter: { goalId } })).sort((a, b) => a.orderIndex - b.orderIndex),
    listAllMilestones: () => milestones.list(),
    getMilestone: (id: string) => milestones.getById(id),
    createMilestone: (input: CreateInput<Milestone>) => milestones.create(input),
    updateMilestone: (id: string, patch: Partial<Omit<Milestone, 'id' | 'userId' | 'createdAt' | 'goalId'>>) =>
      milestones.update(id, patch),
    deleteMilestone: (id: string) => milestones.delete(id),
  }
}

export type GoalsRepository = ReturnType<typeof createGoalsRepository>
