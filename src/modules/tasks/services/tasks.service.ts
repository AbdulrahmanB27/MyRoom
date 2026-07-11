import { todayKey } from '@/core/utils/dates'
import { normalizeTags } from '@/core/utils/tags'
import type { StorageInterface } from '@/core/types'
import { createTasksRepository } from '../storage/tasks.repository'
import type { Project, Task, TaskPriority, TaskStatus } from '../schema'

export type TasksView = 'inbox' | 'today' | 'all' | 'completed' | 'archived'
export type TaskSort = 'priority' | 'due' | 'newest' | 'oldest' | 'updated'

export interface TaskListOptions {
  view: TasksView
  search?: string
  status?: TaskStatus
  priority?: TaskPriority
  projectId?: string
  tag?: string
  sort?: TaskSort
}

export interface ProjectSummary {
  project: Project
  openCount: number
  doneCount: number
}

export interface TasksWidgetOverview {
  dueToday: number
  openCount: number
  criticalCount: number
}

export function isOverdue(task: Task, today = todayKey()): boolean {
  return Boolean(task.dueDate && task.dueDate < today && task.status !== 'completed')
}

function matchesView(task: Task, view: TasksView, today: string): boolean {
  switch (view) {
    case 'inbox':
      return !task.archived && task.status === 'inbox'
    case 'today':
      // Focused, not exhaustive: what's active, urgent, or due.
      return (
        !task.archived &&
        task.status !== 'completed' &&
        (task.status === 'active' || task.priority <= 2 || Boolean(task.dueDate && task.dueDate <= today))
      )
    case 'all':
      return !task.archived && task.status !== 'completed'
    case 'completed':
      return !task.archived && task.status === 'completed'
    case 'archived':
      return task.archived
  }
}

function matchesSearch(task: Task, text: string): boolean {
  const needle = text.trim().toLowerCase()
  if (!needle) return true
  return [task.title, task.description, task.tags.join(' ')].join('\n').toLowerCase().includes(needle)
}

const NO_DUE = '9999-99-99'

function compare(sort: TaskSort): (a: Task, b: Task) => number {
  switch (sort) {
    case 'priority':
      return (a, b) =>
        a.priority - b.priority ||
        (a.dueDate ?? NO_DUE).localeCompare(b.dueDate ?? NO_DUE) ||
        b.createdAt.localeCompare(a.createdAt)
    case 'due':
      return (a, b) => (a.dueDate ?? NO_DUE).localeCompare(b.dueDate ?? NO_DUE) || a.priority - b.priority
    case 'newest':
      return (a, b) => b.createdAt.localeCompare(a.createdAt)
    case 'oldest':
      return (a, b) => a.createdAt.localeCompare(b.createdAt)
    case 'updated':
      return (a, b) => b.updatedAt.localeCompare(a.updatedAt)
  }
}

/** Tasks business logic: quick capture, focus, lifecycle, projects. */
export function createTasksService(storage: StorageInterface) {
  const repository = createTasksRepository(storage)

  async function listTasks(options: TaskListOptions): Promise<Task[]> {
    const today = todayKey()
    const all = await repository.listTasks(options.view === 'archived')
    return all
      .filter((task) => matchesView(task, options.view, today))
      .filter((task) => !options.status || task.status === options.status)
      .filter((task) => !options.priority || task.priority === options.priority)
      .filter((task) => !options.projectId || task.projectId === options.projectId)
      .filter(
        (task) => !options.tag || task.tags.some((tag) => tag.toLowerCase() === options.tag!.toLowerCase()),
      )
      .filter((task) => matchesSearch(task, options.search ?? ''))
      .sort(compare(options.sort ?? 'priority'))
  }

  return {
    listTasks,
    getTask: repository.getTask,

    /** Quick capture: a title is enough. Defaults to inbox, normal priority. */
    async captureTask(input: { title: string; priority?: TaskPriority; projectId?: string }): Promise<Task> {
      const title = input.title.trim()
      if (!title) throw new Error('a task needs a title')
      return repository.createTask({
        title,
        description: '',
        status: 'inbox',
        priority: input.priority ?? 3,
        tags: [],
        projectId: input.projectId,
      })
    },

    async updateTask(
      id: string,
      patch: Partial<Pick<Task, 'title' | 'description' | 'priority' | 'dueDate' | 'projectId' | 'tags'>>,
    ): Promise<Task> {
      const clean = { ...patch }
      if (clean.title !== undefined) {
        const title = clean.title.trim()
        if (!title) throw new Error('a task needs a title')
        clean.title = title
      }
      if (clean.tags !== undefined) clean.tags = normalizeTags(clean.tags)
      return repository.updateTask(id, clean)
    },

    async setStatus(id: string, status: TaskStatus): Promise<Task> {
      return repository.updateTask(id, {
        status,
        completedAt: status === 'completed' ? new Date().toISOString() : undefined,
      })
    },

    /** Checkbox behavior: complete from anywhere, reopen back to active. */
    async toggleComplete(id: string): Promise<Task> {
      const task = await repository.getTask(id)
      if (!task) throw new Error(`task not found: ${id}`)
      return this.setStatus(id, task.status === 'completed' ? 'active' : 'completed')
    },

    archiveTask: (id: string) => repository.archiveTask(id, true),
    restoreTask: (id: string) => repository.archiveTask(id, false),
    /** Permanent. UI must confirm and only offer it on archived tasks. */
    deleteTask: (id: string) => repository.deleteTask(id),

    listProjects: repository.listProjects,
    getProject: repository.getProject,
    async createProject(title: string, description = ''): Promise<Project> {
      const clean = title.trim()
      if (!clean) throw new Error('a project needs a title')
      return repository.createProject({ title: clean, description: description.trim(), status: 'active', tags: [] })
    },
    updateProject: repository.updateProject,
    archiveProject: (id: string) => repository.archiveProject(id, true),

    async projectSummaries(): Promise<ProjectSummary[]> {
      const [projects, tasks] = await Promise.all([repository.listProjects(false), repository.listTasks(false)])
      return projects.map((project) => {
        const own = tasks.filter((task) => task.projectId === project.id)
        return {
          project,
          openCount: own.filter((task) => task.status !== 'completed').length,
          doneCount: own.filter((task) => task.status === 'completed').length,
        }
      })
    },

    /** Distinct tags for filter dropdowns. */
    async listTags(): Promise<string[]> {
      const tasks = await repository.listTasks(true)
      return [...new Set(tasks.flatMap((task) => task.tags))].sort()
    },

    async getWidgetOverview(): Promise<TasksWidgetOverview> {
      const today = todayKey()
      const open = (await repository.listTasks(false)).filter((task) => task.status !== 'completed')
      return {
        dueToday: open.filter((task) => task.dueDate && task.dueDate <= today).length,
        openCount: open.length,
        criticalCount: open.filter((task) => task.priority <= 2).length,
      }
    },
  }
}

export type TasksService = ReturnType<typeof createTasksService>
