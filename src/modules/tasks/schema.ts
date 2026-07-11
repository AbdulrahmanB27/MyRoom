import type { BaseEntity } from '@/core/types'

/**
 * Lifecycle: capture lands in 'inbox', triage moves it to 'planned' or
 * 'active', finishing sets 'completed'. Archiving uses the base flag so
 * a task keeps its status while shelved.
 */
export type TaskStatus = 'inbox' | 'planned' | 'active' | 'completed'

/** 1 critical · 2 important · 3 normal · 4 low · 5 someday */
export type TaskPriority = 1 | 2 | 3 | 4 | 5

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  1: 'Critical',
  2: 'Important',
  3: 'Normal',
  4: 'Low',
  5: 'Someday',
}

export interface Task extends BaseEntity {
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  /** Local 'YYYY-MM-DD'. */
  dueDate?: string
  projectId?: string
  tags: string[]
  completedAt?: string
}

export interface Project extends BaseEntity {
  title: string
  description: string
  status: 'active' | 'completed'
  tags: string[]
}

export const TASKS_COLLECTION = 'tasks.tasks'
export const PROJECTS_COLLECTION = 'tasks.projects'
