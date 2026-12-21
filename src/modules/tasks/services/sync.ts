import type { PlannerItem, PlannerSync } from '@/core/types/plannerSync'
import { isDateKey, todayKey } from '@/core/utils/dates'
import type { Task } from '../schema'
import { createTasksRepository } from '../storage/tasks.repository'

function project(task: Task): PlannerItem {
  return {
    id: task.id,
    version: task.updatedAt,
    value: { kind: 'task', title: task.title, notes: task.description, date: task.dueDate, done: task.status === 'completed' },
    completedAt: task.completedAt,
  }
}

export const tasksSync: PlannerSync = {
  kind: 'task',
  async list(storage) {
    return (await createTasksRepository(storage).listTasks()).map(project)
  },
  async save(storage, incoming, expected) {
    const { value } = incoming
    if (value.kind !== 'task' || !value.title.trim() || (value.date !== undefined && !isDateKey(value.date))) {
      throw new Error('This task needs a title and a valid date.')
    }
    const tasks = createTasksRepository(storage)
    const current = expected && await tasks.getTask(expected.id)
    if (expected && (!current || current.archived || current.updatedAt !== expected.version)) {
      throw new Error('The MyRoom task changed. Check again before syncing.')
    }
    // Capture interprets #folder tokens and invents a date for Today. Imports must do neither.
    const status = value.done ? 'completed' : current && current.status !== 'completed'
      ? current.status
      : value.date && value.date <= todayKey() ? 'active' : 'planned'
    const fields: Pick<Task, 'title' | 'description' | 'dueDate' | 'status' | 'completedAt'> = {
      title: value.title.trim(),
      description: value.notes,
      dueDate: value.date,
      status,
      completedAt: value.done ? (current?.completedAt ?? incoming.completedAt) : undefined,
    }
    return project(current
      ? await tasks.updateTask(current.id, fields, current)
      : await tasks.createTask({ ...fields, priority: 3, tags: [] }))
  },
}
