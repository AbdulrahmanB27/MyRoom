import type { BaseEntity } from '@/core/types'

export type GoalStatus = 'active' | 'completed' | 'paused'

export interface Goal extends BaseEntity {
  title: string
  vision: string
  status: GoalStatus
  targetDate?: string
  priority?: 'low' | 'medium' | 'high'
}

export interface Milestone extends BaseEntity {
  goalId: string
  title: string
  description: string
  orderIndex: number
  completed: boolean
  completedAt?: string
}

export const GOALS_COLLECTION = 'goals.goals'
export const MILESTONES_COLLECTION = 'goals.milestones'
