import type { StorageInterface } from '@/core/types'
import { createGoalsRepository } from '../storage/goals.repository'
import type { Goal, GoalWidgetMode, Milestone } from '../schema'
import { countSteps, findStep, nextStep, percentOf, siblingsOf, staleFlags, stepTree, subtree, type StepNode } from './steps'

export type GoalsView = 'active' | 'completed' | 'archived'

export interface GoalSummary {
  goal: Goal
  /** 0–100 (steps.ts: each step weighs the same as its siblings, sub-steps split their parent's share). */
  percent: number
  /** Every step, sub-steps included; 0 = no roadmap yet. */
  stepCount: number
  /** The first unfinished step with nothing left to break down. */
  nextMilestone?: Milestone
}

export interface GoalDetail extends GoalSummary {
  /** The roadmap, flat, as stored. */
  milestones: Milestone[]
  /** The roadmap as a tree of steps and sub-steps. */
  steps: StepNode[]
}

export interface GoalsWidgetOverview {
  activeCount: number
  featured?: {
    title: string
    /** Vision line or next-milestone line, per the goal's widgetMode. */
    display: string
    percent: number
    stepCount: number
  }
}

function detailOf(goal: Goal, milestones: Milestone[]): GoalDetail {
  const own = milestones.filter((milestone) => milestone.goalId === goal.id)
  const steps = stepTree(own)
  return {
    goal,
    milestones: own,
    steps,
    percent: percentOf(steps),
    stepCount: countSteps(steps),
    nextMilestone: nextStep(steps),
  }
}

/**
 * Changes to one goal's roadmap, one at a time — per storage, across every
 * service instance (each view makes its own). A step's change reads the
 * tree, writes, then settles the parents from a fresh read; two overlapping
 * changes (quick ticks on two sub-steps) could otherwise settle a parent
 * from a read the other had not finished writing.
 */
const roadmapQueues = new WeakMap<StorageInterface, Map<string, Promise<unknown>>>()

function onRoadmap<T>(storage: StorageInterface, goalId: string, change: () => Promise<T>): Promise<T> {
  let queues = roadmapQueues.get(storage)
  if (!queues) roadmapQueues.set(storage, (queues = new Map()))
  const previous = queues.get(goalId) ?? Promise.resolve()
  const next = previous.catch(() => undefined).then(change)
  queues.set(goalId, next)
  void next.catch(() => undefined).then(() => {
    if (queues.get(goalId) === next) queues.delete(goalId)
  })
  return next
}

function summarize(goal: Goal, milestones: Milestone[]): GoalSummary {
  const { percent, stepCount, nextMilestone } = detailOf(goal, milestones)
  return { goal, percent, stepCount, nextMilestone }
}

/**
 * Goals business logic: long-range goals broken into ordered steps, and
 * steps into sub-steps as far as a goal needs. Inspirational but
 * operational — progress is step-based, nothing heavier.
 */
export function createGoalsService(storage: StorageInterface) {
  const repository = createGoalsRepository(storage)

  /** Number a list of sibling steps 0, 1, 2… in the order given, writing only what changed. */
  async function renumber(steps: Milestone[]): Promise<void> {
    await Promise.all(
      steps.map((step, index) =>
        step.orderIndex === index ? Promise.resolve(step) : repository.updateMilestone(step.id, { orderIndex: index }),
      ),
    )
  }

  /** Bring stored completion in line with the tree (a step with sub-steps is done when they all are). */
  async function settle(goalId: string): Promise<void> {
    const stale = staleFlags(stepTree(await repository.listMilestones(goalId)))
    await Promise.all(
      stale.map(({ id, completed }) =>
        repository.updateMilestone(id, { completed, completedAt: completed ? new Date().toISOString() : undefined }),
      ),
    )
  }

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

    /** A step at the end of the goal's roadmap — or, with `parentId`, at the end of that step's sub-steps. */
    async addMilestone(goalId: string, title: string, description = '', parentId?: string): Promise<Milestone> {
      const clean = title.trim()
      if (!clean) throw new Error('a milestone needs a title')
      if (parentId) {
        const parent = await repository.getMilestone(parentId)
        if (!parent || parent.goalId !== goalId) throw new Error(`step not found: ${parentId}`)
      }
      return onRoadmap(storage, goalId, async () => {
        // Last among its siblings — as the tree places them, so a step whose
        // parent is gone counts at the top level, where it shows.
        const tree = stepTree(await repository.listMilestones(goalId))
        const siblings = parentId ? (findStep(tree, parentId)?.children ?? []) : tree
        const created = await repository.createMilestone({
          goalId,
          ...(parentId ? { parentId } : {}),
          title: clean,
          description: description.trim(),
          orderIndex: siblings.reduce((last, node) => Math.max(last, node.step.orderIndex + 1), 0),
          completed: false,
        })
        // A finished step that gains a sub-step has something left to do again.
        await settle(goalId)
        return created
      })
    },

    async updateMilestone(id: string, patch: Partial<Pick<Milestone, 'title' | 'description'>>): Promise<Milestone> {
      if (patch.title !== undefined && !patch.title.trim()) throw new Error('a milestone needs a title')
      // Only what was passed: a rename must not blank the description.
      const clean: Partial<Pick<Milestone, 'title' | 'description'>> = {}
      if (patch.title !== undefined) clean.title = patch.title.trim()
      if (patch.description !== undefined) clean.description = patch.description.trim()
      return repository.updateMilestone(id, clean)
    },

    /**
     * The checkbox. A step with sub-steps ticks them all — or, when they are
     * all done already, reopens them all; a sub-step ticked or reopened
     * settles the steps above it.
     */
    async toggleMilestone(id: string): Promise<Milestone> {
      const found = await repository.getMilestone(id)
      if (!found) throw new Error(`milestone not found: ${id}`)
      return onRoadmap(storage, found.goalId, async () => {
        const milestone = (await repository.getMilestone(id)) ?? found
        const node = findStep(stepTree(await repository.listMilestones(milestone.goalId)), id)
        const completed = !(node?.done ?? milestone.completed)
        const now = new Date().toISOString()
        const affected = node ? subtree(node) : [milestone]
        await Promise.all(
          affected
            .filter((step) => step.completed !== completed)
            .map((step) => repository.updateMilestone(step.id, { completed, completedAt: completed ? now : undefined })),
        )
        await settle(milestone.goalId)
        return (await repository.getMilestone(id))!
      })
    },

    /**
     * Swap with the neighbour above/below among its siblings (as the tree
     * places them), then number the siblings afresh — two steps added at
     * once can share an orderIndex, and swapping equal numbers moves nothing.
     */
    async moveMilestone(id: string, direction: 'up' | 'down'): Promise<void> {
      const milestone = await repository.getMilestone(id)
      if (!milestone) throw new Error(`milestone not found: ${id}`)
      await onRoadmap(storage, milestone.goalId, async () => {
        const tree = stepTree(await repository.listMilestones(milestone.goalId))
        const siblings = (siblingsOf(tree, id) ?? []).map((node) => node.step)
        const index = siblings.findIndex((step) => step.id === id)
        const other = direction === 'up' ? index - 1 : index + 1
        if (index < 0 || other < 0 || other >= siblings.length) return
        const swapped = [...siblings]
        swapped[index] = siblings[other]
        swapped[other] = siblings[index]
        await renumber(swapped)
      })
    },

    /** Permanent: the step and its sub-steps. */
    async deleteMilestone(id: string): Promise<void> {
      const milestone = await repository.getMilestone(id)
      if (!milestone) return
      await onRoadmap(storage, milestone.goalId, async () => {
        const tree = stepTree(await repository.listMilestones(milestone.goalId))
        const node = findStep(tree, id)
        const siblings = (siblingsOf(tree, id) ?? []).map((sibling) => sibling.step).filter((step) => step.id !== id)
        await Promise.all((node ? subtree(node) : [milestone]).map((step) => repository.deleteMilestone(step.id)))
        // Close the gap it left, so orderIndex stays contiguous.
        await renumber(siblings)
        // Removing the last unfinished sub-step finishes its parent.
        await settle(milestone.goalId)
      })
    },

    listMilestones: repository.listMilestones,

    async goalSummaries(view: GoalsView = 'active'): Promise<GoalSummary[]> {
      const [goals, milestones] = await Promise.all([this.listGoals(view), repository.listAllMilestones()])
      return goals
        .map((goal) => summarize(goal, milestones))
        .sort((a, b) => a.goal.priority - b.goal.priority || a.goal.createdAt.localeCompare(b.goal.createdAt))
    },

    /** Every goal in a view with its roadmap, in the summaries' order. */
    async goalDetails(view: GoalsView = 'active'): Promise<GoalDetail[]> {
      const [goals, milestones] = await Promise.all([this.listGoals(view), repository.listAllMilestones()])
      return goals
        .map((goal) => detailOf(goal, milestones))
        .sort((a, b) => a.goal.priority - b.goal.priority || a.goal.createdAt.localeCompare(b.goal.createdAt))
    },

    async getGoalDetail(id: string): Promise<GoalDetail | undefined> {
      const goal = await repository.getGoal(id)
      if (!goal) return undefined
      return detailOf(goal, await repository.listMilestones(id))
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
          percent: featured.percent,
          stepCount: featured.stepCount,
        },
      }
    },
  }
}

export type GoalsService = ReturnType<typeof createGoalsService>
