import type { BaseEntity } from '@/core/types'

export type GoalStatus = 'active' | 'completed'

/** What a goal shows on widgets and summaries: the destination or the next step. */
export type GoalWidgetMode = 'final-goal' | 'next-milestone'

export interface Goal extends BaseEntity {
  title: string
  /** The motivational "why" — shown large on the goal poster. */
  vision: string
  status: GoalStatus
  /** Local 'YYYY-MM-DD'; optional — V1 stays light on deadlines. */
  targetDate?: string
  /** 1 = highest. Picks the featured goal; keep it subtle in UI. */
  priority: number
  widgetMode: GoalWidgetMode
  completedAt?: string
  /**
   * Place in the person's own order (drag to reorder; core/utils/manualOrder).
   * Absent until the first drag: such goals follow in the old order —
   * priority, then oldest first — so a new one lands last.
   */
  orderIndex?: number
}

/**
 * A step on a goal's roadmap ("milestone" in storage). Steps nest: a
 * sub-step points at the step it breaks down, as deep as needed
 * (services/steps.ts shapes the tree and says what is done).
 */
export interface Milestone extends BaseEntity {
  goalId: string
  /** The step this one breaks down; absent for the goal's own steps. */
  parentId?: string
  title: string
  description: string
  /** Position among its siblings (same goal and parent); contiguous integers from 0. */
  orderIndex: number
  /** A step with sub-steps keeps this in line with them: done when they all are. */
  completed: boolean
  completedAt?: string
}

export const GOALS_COLLECTION = 'goals.goals'
export const MILESTONES_COLLECTION = 'goals.milestones'
