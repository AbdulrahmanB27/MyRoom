import type { StorageInterface } from '@/core/types'
import { PROJECTS_COLLECTION, TASKS_COLLECTION, type Project, type Task } from '../schema'

/** Translates Tasks needs into shared storage calls. No business rules. */
export function createTasksRepository(storage: StorageInterface) {
  const tasks = storage.store<Task>(TASKS_COLLECTION)
  const projects = storage.store<Project>(PROJECTS_COLLECTION)

  return {
    listTasks: (includeArchived = false) => tasks.list({ includeArchived }),
    getTask: (id: string) => tasks.getById(id),
    createTask: (input: Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'tags'> & Partial<Pick<Task, 'dueDate' | 'projectId' | 'completedAt'>>) =>
      tasks.create(input),
    updateTask: (id: string, patch: Partial<Omit<Task, 'id' | 'userId' | 'createdAt'>>, expected?: Task) => tasks.update(id, patch, expected),
    archiveTask: (id: string, archived = true) => tasks.archive(id, archived),
    deleteTask: (id: string) => tasks.delete(id),

    listProjects: (includeArchived = false) =>
      projects.list({ includeArchived, sortBy: 'createdAt', sortDir: 'asc' }),
    getProject: (id: string) => projects.getById(id),
    createProject: (input: Pick<Project, 'title' | 'description' | 'status' | 'tags'> & Partial<Pick<Project, 'color'>>) =>
      projects.create(input),
    updateProject: (id: string, patch: Partial<Omit<Project, 'id' | 'userId' | 'createdAt'>>) =>
      projects.update(id, patch),
    archiveProject: (id: string, archived = true) => projects.archive(id, archived),
    deleteProject: (id: string) => projects.delete(id),
  }
}

export type TasksRepository = ReturnType<typeof createTasksRepository>
