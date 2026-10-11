import type { BaseEntity } from '@/core/types'

/**
 * Where a task lives: 'active' = on Today, 'planned' = Later (a planned
 * task with a dueDate comes back to Today on that day), 'completed' =
 * Done. 'inbox' is legacy — never written any more, read as Today
 * (whenOf in the service); stored values are not migrated because
 * several clients share one data file. Archiving uses the base flag so a
 * task keeps its status while shelved.
 */
export type TaskStatus = 'inbox' | 'planned' | 'active' | 'completed'

/** 1 critical · 2 important · 3 normal · 4 low · 5 lowest. Sorts and badges; never decides a list. */
export type TaskPriority = 1 | 2 | 3 | 4 | 5

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  1: 'Critical',
  2: 'Important',
  3: 'Normal',
  4: 'Low',
  5: 'Lowest',
}

export interface Task extends BaseEntity {
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  /** Local 'YYYY-MM-DD'. A task created for Today gets today's (captureTask); the editor can change it. */
  dueDate?: string
  projectId?: string
  tags: string[]
  completedAt?: string
  /**
   * Place in "My order" (drag to reorder; core/utils/manualOrder) — one
   * order through every open task, of which Today, Later and All each show
   * their part. Absent until the first drag: such tasks follow in the order
   * they were added, so a new one lands last.
   */
  orderIndex?: number
}

export interface Project extends BaseEntity {
  title: string
  description: string
  status: 'active' | 'completed'
  tags: string[]
}

export const TASKS_COLLECTION = 'tasks.tasks'
export const PROJECTS_COLLECTION = 'tasks.projects'
