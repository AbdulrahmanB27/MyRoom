import type { StorageInterface } from '@/core/types'
import { createGoalsRepository } from '../storage/goals.repository'
import type { Goal, GoalWidgetMode, Milestone } from '../schema'

export type GoalsView = 'active' | 'completed' | 'archived'

export interface GoalSummary {
  goal: Goal
  doneCount: number
  totalCount: number
  nextMilestone?: Milestone
}

export interface GoalDetail {
  goal: Goal
  milestones: Milestone[]
  doneCount: number
  totalCount: number
  nextMilestone?: Milestone
}

export interface GoalsWidgetOverview {
  activeCount: number
  featured?: {
    title: string
    /** Vision line or next-milestone line, per the goal's widgetMode. */
    display: string
    doneCount: number
    totalCount: number
  }
}

function nextOf(milestones: Milestone[]): Milestone | undefined {
  return milestones.find((milestone) => !milestone.completed)
}

function summarize(goal: Goal, milestones: Milestone[]): GoalSummary {
  const own = milestones.filter((m) => m.goalId === goal.id).sort((a, b) => a.orderIndex - b.orderIndex)
  return {
    goal,
    doneCount: own.filter((m) => m.completed).length,
    totalCount: own.length,
    nextMilestone: nextOf(own),
  }
}

/**
 * Goals business logic: long-range goals broken into ordered milestones.
 * Inspirational but operational — progress is milestone-based, nothing
 * heavier in V1.
 */
export function createGoalsService(storage: StorageInterface) {
  const repository = createGoalsRepository(storage)

  return {
    getGoal: repository.getGoal,

    async listGoals(view: GoalsView): Promise<Goal[]> {
      const all = await repository.listGoals(view === 'archived')
      switch (view) {
        case 'active':
          return all.filter((goal) => !goal.archived && goal.status === 'active')
        case 'completed':
          return all.filter((goal) => !goal.archived && goal.status === 'completed')
        case 'archived':
          return all.filter((goal) => goal.archived)
      }
    },

    async createGoal(input: { title: string; vision?: string }): Promise<Goal> {
      const title = input.title.trim()
      if (!title) throw new Error('a goal needs a title')
      return repository.createGoal({
        title,
        vision: input.vision?.trim() ?? '',
        status: 'active',
        priority: 3,
        widgetMode: 'next-milestone',
      })
    },

    async updateGoal(
      id: string,
      patch: Partial<Pick<Goal, 'title' | 'vision' | 'targetDate' | 'priority' | 'widgetMode'>>,
    ): Promise<Goal> {
      const clean = { ...patch }
      if (clean.title !== undefined) {
        const title = clean.title.trim()
        if (!title) throw new Error('a goal needs a title')
        clean.title = title
      }
      if (clean.vision !== undefined) clean.vision = clean.vision.trim()
      return repository.updateGoal(id, clean)
    },

    async setGoalStatus(id: string, status: Goal['status']): Promise<Goal> {
      return repository.updateGoal(id, {
        status,
        completedAt: status === 'completed' ? new Date().toISOString() : undefined,
      })
    },
    archiveGoal: (id: string) => repository.archiveGoal(id, true),
    restoreGoal: (id: string) => repository.archiveGoal(id, false),
    /** Permanent; also removes the goal's milestones. Confirm in UI first. */
    async deleteGoal(id: string): Promise<void> {
      const milestones = await repository.listMilestones(id)
      await Promise.all(milestones.map((milestone) => repository.deleteMilestone(milestone.id)))
      await repository.deleteGoal(id)
    },

    async addMilestone(goalId: string, title: string, description = ''): Promise<Milestone> {
      const clean = title.trim()
      if (!clean) throw new Error('a milestone needs a title')
      const existing = await repository.listMilestones(goalId)
      return repository.createMilestone({
        goalId,
        title: clean,
        description: description.trim(),
        orderIndex: existing.length,
        completed: false,
      })
    },

    async updateMilestone(id: string, patch: Partial<Pick<Milestone, 'title' | 'description'>>): Promise<Milestone> {
      if (patch.title !== undefined && !patch.title.trim()) throw new Error('a milestone needs a title')
      return repository.updateMilestone(id, {
        ...patch,
        title: patch.title?.trim(),
        description: patch.description?.trim(),
      })
    },

    async toggleMilestone(id: string): Promise<Milestone> {
      const milestone = await repository.getMilestone(id)
      if (!milestone) throw new Error(`milestone not found: ${id}`)
      const completed = !milestone.completed
      return repository.updateMilestone(id, {
        completed,
        completedAt: completed ? new Date().toISOString() : undefined,
      })
    },

    /** Swap with the neighbor above/below; keeps orderIndex contiguous. */
    async moveMilestone(id: string, direction: 'up' | 'down'): Promise<void> {
      const milestone = await repository.getMilestone(id)
      if (!milestone) throw new Error(`milestone not found: ${id}`)
      const siblings = await repository.listMilestones(milestone.goalId)
      const index = siblings.findIndex((m) => m.id === id)
      const swapWith = siblings[direction === 'up' ? index - 1 : index + 1]
      if (!swapWith) return
      await repository.updateMilestone(milestone.id, { orderIndex: swapWith.orderIndex })
      await repository.updateMilestone(swapWith.id, { orderIndex: milestone.orderIndex })
    },

    async deleteMilestone(id: string): Promise<void> {
      const milestone = await repository.getMilestone(id)
      if (!milestone) return
      await repository.deleteMilestone(id)
      // close the gap so orderIndex stays contiguous
      const siblings = await repository.listMilestones(milestone.goalId)
      await Promise.all(
        siblings.map((sibling, index) =>
          sibling.orderIndex === index
            ? Promise.resolve(sibling)
            : repository.updateMilestone(sibling.id, { orderIndex: index }),
        ),
      )
    },

    listMilestones: repository.listMilestones,

    async goalSummaries(view: GoalsView = 'active'): Promise<GoalSummary[]> {
      const [goals, milestones] = await Promise.all([this.listGoals(view), repository.listAllMilestones()])
      return goals
        .map((goal) => summarize(goal, milestones))
        .sort((a, b) => a.goal.priority - b.goal.priority || a.goal.createdAt.localeCompare(b.goal.createdAt))
    },

    async getGoalDetail(id: string): Promise<GoalDetail | undefined> {
      const goal = await repository.getGoal(id)
      if (!goal) return undefined
      const milestones = await repository.listMilestones(id)
      return {
        goal,
        milestones,
        doneCount: milestones.filter((m) => m.completed).length,
        totalCount: milestones.length,
        nextMilestone: nextOf(milestones),
      }
    },

    /** The featured goal is the highest-priority active goal. */
    async getWidgetOverview(): Promise<GoalsWidgetOverview> {
      const summaries = await this.goalSummaries('active')
      const featured = summaries[0]
      if (!featured) return { activeCount: 0 }
      const mode: GoalWidgetMode = featured.goal.widgetMode
      const display =
        mode === 'next-milestone' && featured.nextMilestone
          ? `Next: ${featured.nextMilestone.title}`
          : featured.goal.vision || featured.goal.title
      return {
        activeCount: summaries.length,
        featured: {
          title: featured.goal.title,
          display,
          doneCount: featured.doneCount,
          totalCount: featured.totalCount,
        },
      }
    },
  }
}

export type GoalsService = ReturnType<typeof createGoalsService>
