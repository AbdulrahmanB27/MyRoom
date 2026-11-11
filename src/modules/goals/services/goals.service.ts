import { removeLinksFor } from '@/core/links/linkService'
import { inTurn } from '@/core/storage/writeQueue'
import { addDays, dateKey, parseDateKey, todayKey } from '@/core/utils/dates'
import { byManualOrder, reorderPlan } from '@/core/utils/manualOrder'
import type { StorageInterface } from '@/core/types'
import { createGoalsRepository } from '../storage/goals.repository'
import { GOALS_COLLECTION, type Goal, type GoalWidgetMode, type Milestone } from '../schema'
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

/** The dashboard's Goals panel and key number (manifest `insight`), from one read. */
export interface GoalsInsight {
  /** The active goals with their progress, in your order. */
  goals: GoalSummary[]
  /** Steps finished this month, and in the whole of last month (see `finishedSteps`). */
  stepsThisMonth: number
  stepsLastMonth: number
  /** Steps finished each week (from Monday), the last `weeks` weeks, oldest first; the last is this week. */
  weekly: { start: string; count: number }[]
}

/**
 * The days steps were finished on, one per step someone ticked: a step
 * with nothing left to break down, done, by its local day. A step that
 * finished because its sub-steps all did isn't counted again — the work
 * was the sub-steps.
 */
export function finishedSteps(milestones: Milestone[]): string[] {
  const days: string[] = []
  const visit = (nodes: StepNode[]) => {
    for (const node of nodes) {
      if (node.children.length > 0) visit(node.children)
      else if (node.done && node.step.completedAt) days.push(dateKey(new Date(node.step.completedAt)))
    }
  }
  const byGoal = new Map<string, Milestone[]>()
  for (const milestone of milestones) byGoal.set(milestone.goalId, [...(byGoal.get(milestone.goalId) ?? []), milestone])
  for (const steps of byGoal.values()) visit(stepTree(steps))
  return days
}

/** Monday of the week a date falls in. */
function mondayOf(date: string): string {
  return addDays(date, -((parseDateKey(date).getDay() + 6) % 7))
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
 * Changes to one goal's roadmap, one at a time (core/storage/writeQueue). A
 * step's change reads the tree, writes, then settles the parents from a
 * fresh read; two overlapping changes (quick ticks on two sub-steps) could
 * otherwise settle a parent from a read the other had not finished writing.
 */
function onRoadmap<T>(storage: StorageInterface, goalId: string, change: () => Promise<T>): Promise<T> {
  return inTurn(storage, `goals.roadmap:${goalId}`, change)
}

/**
 * The person's own order. Goals never dragged follow it in the order there
 * was before — priority, then oldest first — so data from before reads as
 * it always did.
 */
const goalOrder = byManualOrder<Goal>((a, b) => a.priority - b.priority || a.createdAt.localeCompare(b.createdAt))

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

    /** A view's goals in your order (goalOrder) — the cards, the roadmaps, search. */
    async listGoals(view: GoalsView): Promise<Goal[]> {
      const all = (await repository.listGoals(view === 'archived')).sort(goalOrder)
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

    /**
     * Completing stamps the moment; `completedAt` puts an earlier one back
     * instead (undoing a reactivate keeps the day it was really reached).
     */
    async setGoalStatus(id: string, status: Goal['status'], completedAt?: string): Promise<Goal> {
      return repository.updateGoal(id, {
        status,
        completedAt: status === 'completed' ? (completedAt ?? new Date().toISOString()) : undefined,
      })
    },
    /** `archivedAt` puts an undone restore back on the day it was first archived. */
    archiveGoal: (id: string, archivedAt?: string) => repository.archiveGoal(id, true, archivedAt),
    restoreGoal: (id: string) => repository.archiveGoal(id, false),

    /**
     * Drag to reorder: `ids` in their new order, usually the Active list.
     * Completed and archived goals hold places in the same order and keep
     * them, so one brought back returns where it was.
     */
    async reorderGoals(ids: string[]): Promise<void> {
      await inTurn(storage, GOALS_COLLECTION, async () => {
        const plan = reorderPlan((await repository.listGoals(true)).sort(goalOrder), ids)
        await Promise.all(plan.map(({ id, orderIndex }) => repository.updateGoal(id, { orderIndex })))
      })
    },
    /** Permanent; also removes the goal's milestones and its links. Confirm in UI first. */
    async deleteGoal(id: string): Promise<void> {
      const milestones = await repository.listMilestones(id)
      await Promise.all(milestones.map((milestone) => repository.deleteMilestone(milestone.id)))
      await repository.deleteGoal(id)
      await removeLinksFor(storage, 'goals', [id])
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
     * Drag to reorder one list of sibling steps: `ids` in their new order.
     * The siblings are those of the first step found, as the tree places
     * them (a step whose parent is gone moves among the top-level steps it
     * shows with); ids from anywhere else are ignored, so a step never jumps
     * a level. The siblings are numbered afresh — two steps added at once
     * can share an orderIndex.
     */
    async reorderMilestones(ids: string[]): Promise<void> {
      let first: Milestone | undefined
      for (const id of ids) {
        first = await repository.getMilestone(id)
        if (first) break
      }
      if (!first) return
      const { id, goalId } = first
      await onRoadmap(storage, goalId, async () => {
        const tree = stepTree(await repository.listMilestones(goalId))
        const plan = reorderPlan((siblingsOf(tree, id) ?? []).map((node) => node.step), ids)
        await Promise.all(plan.map((write) => repository.updateMilestone(write.id, { orderIndex: write.orderIndex })))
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

    /** A view's goals with their progress, in your order. */
    async goalSummaries(view: GoalsView = 'active'): Promise<GoalSummary[]> {
      const [goals, milestones] = await Promise.all([this.listGoals(view), repository.listAllMilestones()])
      return goals.map((goal) => summarize(goal, milestones))
    },

    /** Every goal in a view with its roadmap, in the summaries' order. */
    async goalDetails(view: GoalsView = 'active'): Promise<GoalDetail[]> {
      const [goals, milestones] = await Promise.all([this.listGoals(view), repository.listAllMilestones()])
      return goals.map((goal) => detailOf(goal, milestones))
    },

    async getGoalDetail(id: string): Promise<GoalDetail | undefined> {
      const goal = await repository.getGoal(id)
      if (!goal) return undefined
      return detailOf(goal, await repository.listMilestones(id))
    },

    /**
     * The dashboard insight: the active goals' progress, and the steps
     * finished this month, last month and each of the last `weeks` weeks —
     * on any goal still kept, reached or archived ones too: work done is done.
     */
    async getInsight(options: { today?: string; weeks?: number } = {}): Promise<GoalsInsight> {
      const { today = todayKey(), weeks = 8 } = options
      const [goals, milestones] = await Promise.all([this.listGoals('active'), repository.listAllMilestones()])
      const kept = new Set((await repository.listGoals(true)).map((goal) => goal.id))
      const finished = finishedSteps(milestones.filter((milestone) => kept.has(milestone.goalId)))
      const at = parseDateKey(today)
      const month = today.slice(0, 7)
      const lastMonth = dateKey(new Date(at.getFullYear(), at.getMonth() - 1, 1)).slice(0, 7)
      const thisWeek = mondayOf(today)
      const weekly = Array.from({ length: weeks }, (_, index) => {
        const start = addDays(thisWeek, -7 * (weeks - 1 - index))
        const end = addDays(start, 6)
        return { start, count: finished.filter((day) => day >= start && day <= end).length }
      })
      return {
        goals: goals.map((goal) => summarize(goal, milestones)),
        stepsThisMonth: finished.filter((day) => day.startsWith(month) && day <= today).length,
        stepsLastMonth: finished.filter((day) => day.startsWith(lastMonth)).length,
        weekly,
      }
    },

    /**
     * The featured goal is the highest-priority active goal; among equals,
     * the first in your order (before any drag: the oldest, as always).
     */
    async getWidgetOverview(): Promise<GoalsWidgetOverview> {
      const summaries = await this.goalSummaries('active')
      const featured = summaries.reduce<GoalSummary | undefined>(
        (best, summary) => (!best || summary.goal.priority < best.goal.priority ? summary : best),
        undefined,
      )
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
