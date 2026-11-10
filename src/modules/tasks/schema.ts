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

/**
 * A folder of tasks. "Folder" is the word the UI uses; the record, its
 * collection and `Task.projectId` keep the old name, so links, routes and
 * settings stay as they were. `status` is legacy — folders don't finish:
 * kept on the record, never shown. An archived one (only older clients
 * archived folders) is off the folder lists, and its tasks read as having
 * no folder until it is restored.
 */
export interface Project extends BaseEntity {
  title: string
  description: string
  status: 'active' | 'completed'
  tags: string[]
  /** Hex from FOLDER_COLORS: the folder's dot. Absent on folders made before colours (2026-11-10). */
  color?: string
}

/** A folder's colours: the dot beside its name, never text. The names label the swatches. */
export const FOLDER_COLORS = [
  { value: '#3d6cb4', name: 'Blue' },
  { value: '#41845a', name: 'Green' },
  { value: '#a8770e', name: 'Amber' },
  { value: '#7a58b8', name: 'Violet' },
  { value: '#bb5c52', name: 'Brick' },
  { value: '#4f8f8b', name: 'Teal' },
  { value: '#ae4976', name: 'Berry' },
  { value: '#8a6d4f', name: 'Walnut' },
] as const

export const TASKS_COLLECTION = 'tasks.tasks'
export const PROJECTS_COLLECTION = 'tasks.projects'
