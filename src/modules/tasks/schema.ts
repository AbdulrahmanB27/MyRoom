import type { BaseEntity } from '@/core/types'

export type TaskStatus = 'inbox' | 'todo' | 'in-progress' | 'completed'
export type TaskPriority = 'low' | 'medium' | 'high'

export interface Task extends BaseEntity {
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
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
