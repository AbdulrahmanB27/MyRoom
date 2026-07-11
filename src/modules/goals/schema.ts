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
}

export interface Milestone extends BaseEntity {
  goalId: string
  title: string
  description: string
  /** Position in the roadmap; contiguous integers from 0. */
  orderIndex: number
  completed: boolean
  completedAt?: string
}

export const GOALS_COLLECTION = 'goals.goals'
export const MILESTONES_COLLECTION = 'goals.milestones'
