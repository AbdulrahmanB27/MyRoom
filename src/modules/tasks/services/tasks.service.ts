import { inTurn } from '@/core/storage/writeQueue'
import { dateKey, parseDateKey, todayKey } from '@/core/utils/dates'
import { byManualOrder, reorderPlan } from '@/core/utils/manualOrder'
import { normalizeTags } from '@/core/utils/tags'
import type { StorageInterface } from '@/core/types'
import { createTasksRepository } from '../storage/tasks.repository'
import { TASKS_COLLECTION, type Project, type Task, type TaskPriority, type TaskStatus } from '../schema'
import type { ListOrder } from '../settings'

export type TasksView = 'today' | 'later' | 'all' | 'completed' | 'archived'
/** The two lists an open task can be on — always exactly one of them. */
export type TaskWhen = 'today' | 'later'
/** 'manual' is "My order": the one the person drags (Task.orderIndex). */
export type TaskSort = 'priority' | 'due' | 'newest' | 'oldest' | 'updated' | 'manual'

export interface TaskListOptions {
  view: TasksView
  search?: string
  /** Narrows open tasks to one list (the All view's filter). */
  when?: TaskWhen
  priority?: TaskPriority
  projectId?: string
  tag?: string
  /** Omitted: the view's own order — Today overdue-first, Later by date, the rest by priority. */
  sort?: TaskSort
}

export interface ProjectSummary {
  project: Project
  openCount: number
  doneCount: number
}

export interface TasksWidgetOverview {
  /** Open tasks on Today — the Today tab's exact rule. */
  today: number
  /** The Today tasks whose date has passed. */
  overdue: number
  later: number
  /** Tasks finished today, wherever they were (todayProgress). */
  doneToday: number
  /** What's next: the first few on Today, in the order the Today tab shows them. */
  next: { id: string; title: string; overdue: boolean }[]
}

/** Today's progress: tasks finished today against those plus what is still on Today. */
export interface TodayProgress {
  done: number
  total: number
}

/** Finished today — by the local calendar, like every other "today" here. */
export function doneOn(task: Task, today = todayKey()): boolean {
  return task.status === 'completed' && Boolean(task.completedAt) && dateKey(new Date(task.completedAt!)) === today
}

export function isOverdue(task: Task, today = todayKey()): boolean {
  return Boolean(task.dueDate && task.dueDate < today && task.status !== 'completed')
}

/**
 * The one rule for which list a task is on. Status decides; a date only
 * brings a Later task back to Today once it arrives. Priority never
 * decides. Legacy 'inbox' reads as Today. Archiving is a separate flag
 * the views check on their own.
 */
export function whenOf(task: Task, today = todayKey()): TaskWhen | 'done' {
  if (task.status === 'completed') return 'done'
  if (task.status === 'planned' && (!task.dueDate || task.dueDate > today)) return 'later'
  return 'today'
}

function matchesView(task: Task, view: TasksView, today: string): boolean {
  if (view === 'archived') return task.archived
  if (task.archived) return false
  switch (view) {
    case 'today':
    case 'later':
      return whenOf(task, today) === view
    case 'all':
      return task.status !== 'completed'
    case 'completed':
      return task.status === 'completed'
  }
}

function matchesSearch(task: Task, text: string): boolean {
  const needle = text.trim().toLowerCase()
  if (!needle) return true
  return [task.title, task.description, task.tags.join(' ')].join('\n').toLowerCase().includes(needle)
}

const NO_DUE = '9999-99-99'

/**
 * A real 'YYYY-MM-DD' — what the date field writes — or nothing. The
 * lists compare dates as text, so '2026-10-5' or 'tomorrow' stored as-is
 * would strand a Later task (it comes back to Today weeks late, or never).
 */
function cleanDate(value: string | undefined): string | undefined {
  if (!value) return undefined
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) && dateKey(parseDateKey(value)) === value) return value
  throw new Error(`a date must be a real YYYY-MM-DD day: ${value}`)
}
const newest = (a: Task, b: Task) => b.createdAt.localeCompare(a.createdAt)
const oldest = (a: Task, b: Task) => a.createdAt.localeCompare(b.createdAt)

function compare(sort: TaskSort): (a: Task, b: Task) => number {
  switch (sort) {
    case 'priority':
      return (a, b) =>
        a.priority - b.priority || (a.dueDate ?? NO_DUE).localeCompare(b.dueDate ?? NO_DUE) || newest(a, b)
    case 'due':
      return (a, b) =>
        (a.dueDate ?? NO_DUE).localeCompare(b.dueDate ?? NO_DUE) || a.priority - b.priority || newest(a, b)
    case 'newest':
      return newest
    case 'oldest':
      return oldest
    case 'updated':
      return (a, b) => b.updatedAt.localeCompare(a.updatedAt)
    case 'manual':
      // Tasks never dragged follow the dragged ones in the order they were added: a new task lands last.
      return byManualOrder(oldest)
  }
}

/** Today's order: overdue first, then due today, then priority, then newest. */
function todayOrder(today: string): (a: Task, b: Task) => number {
  const rank = (task: Task) => (!task.dueDate || task.dueDate > today ? 2 : task.dueDate < today ? 0 : 1)
  return (a, b) => rank(a) - rank(b) || a.priority - b.priority || newest(a, b)
}

function naturalOrder(view: TasksView, today: string): (a: Task, b: Task) => number {
  if (view === 'today') return todayOrder(today)
  return compare(view === 'later' ? 'due' : 'priority')
}

/** Tasks business logic: Today and Later, lifecycle, projects. */
export function createTasksService(storage: StorageInterface) {
  const repository = createTasksRepository(storage)

  async function listTasks(options: TaskListOptions): Promise<Task[]> {
    const today = todayKey()
    const all = await repository.listTasks(options.view === 'archived')
    return all
      .filter((task) => matchesView(task, options.view, today))
      .filter((task) => !options.when || whenOf(task, today) === options.when)
      .filter((task) => !options.priority || task.priority === options.priority)
      .filter((task) => !options.projectId || task.projectId === options.projectId)
      .filter(
        (task) => !options.tag || task.tags.some((tag) => tag.toLowerCase() === options.tag!.toLowerCase()),
      )
      .filter((task) => matchesSearch(task, options.search ?? ''))
      .sort(options.sort ? compare(options.sort) : naturalOrder(options.view, today))
  }

  async function existing(id: string): Promise<Task> {
    const task = await repository.getTask(id)
    if (!task) throw new Error(`task not found: ${id}`)
    return task
  }

  return {
    listTasks,
    getTask: repository.getTask,

    /**
     * Quick capture: a title is enough. Lands on Today unless told Later;
     * normal priority. A task for Today is dated today unless a date is
     * given — every way in (quick add, the hub's quick add, `n`, the MCP
     * server) comes through here, so they all agree. Left undone, it reads
     * as overdue tomorrow and comes first on Today then.
     */
    async captureTask(input: {
      title: string
      priority?: TaskPriority
      projectId?: string
      dueDate?: string
      when?: TaskWhen
    }): Promise<Task> {
      const title = input.title.trim()
      if (!title) throw new Error('a task needs a title')
      const later = input.when === 'later'
      return repository.createTask({
        title,
        description: '',
        status: later ? 'planned' : 'active',
        priority: input.priority ?? 3,
        tags: [],
        projectId: input.projectId,
        dueDate: cleanDate(input.dueDate) ?? (later ? undefined : todayKey()),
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
      if ('dueDate' in clean) clean.dueDate = cleanDate(clean.dueDate)
      return repository.updateTask(id, clean)
    },

    /** Legacy 'inbox' is read, never written. */
    async setStatus(id: string, status: Exclude<TaskStatus, 'inbox'>): Promise<Task> {
      return repository.updateTask(id, {
        status,
        completedAt: status === 'completed' ? new Date().toISOString() : undefined,
      })
    },

    /** Onto Today now. The date stays, so a future one just reads as a deadline. */
    async moveToToday(id: string): Promise<Task> {
      await existing(id)
      return repository.updateTask(id, { status: 'active', completedAt: undefined })
    },

    /**
     * Off Today, until brought back. A date that has already arrived would
     * keep it there, so it is cleared — a task added to Today carries
     * today's date, and Later is a shelf, not a snooze (the owner's call,
     * 2026-10-14). A future date stays and brings it back that day.
     */
    async moveToLater(id: string): Promise<Task> {
      const task = await existing(id)
      return repository.updateTask(id, {
        status: 'planned',
        completedAt: undefined,
        ...(task.dueDate && task.dueDate <= todayKey() ? { dueDate: undefined } : {}),
      })
    },

    /** Checkbox behavior: complete from anywhere, reopen back onto Today. */
    async toggleComplete(id: string): Promise<Task> {
      const task = await existing(id)
      return this.setStatus(id, task.status === 'completed' ? 'active' : 'completed')
    },

    /**
     * Drag to reorder in "My order": `ids` in their new order. One order runs
     * through every open task, so the ids — usually a part of it: Today's,
     * Later's, a filtered few — trade the places they hold and the rest keep
     * theirs. Done and archived tasks keep what they had and come back there.
     */
    async reorderTasks(ids: string[]): Promise<void> {
      await inTurn(storage, TASKS_COLLECTION, async () => {
        const plan = reorderPlan(await listTasks({ view: 'all', sort: 'manual' }), ids)
        await Promise.all(plan.map(({ id, orderIndex }) => repository.updateTask(id, { orderIndex })))
      })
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
    restoreProject: (id: string) => repository.archiveProject(id, false),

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

    /**
     * Counts by the same rule as the tabs, so the widget and Today never
     * disagree — and the first `next` tasks on Today, in Today's `order`
     * (its own, or My order: whichever the Today tab is set to).
     */
    async getWidgetOverview({
      order = 'natural',
      next = 3,
    }: { order?: ListOrder; next?: number } = {}): Promise<TasksWidgetOverview> {
      const today = todayKey()
      const overview: TasksWidgetOverview = { today: 0, overdue: 0, later: 0, doneToday: 0, next: [] }
      const onToday: Task[] = []
      for (const task of await repository.listTasks(true)) {
        // Work finished today stays today's, filed away or not.
        if (doneOn(task, today)) overview.doneToday += 1
        if (task.archived) continue
        const when = whenOf(task, today)
        if (when === 'later') overview.later += 1
        if (when !== 'today') continue
        overview.today += 1
        onToday.push(task)
        if (isOverdue(task, today)) overview.overdue += 1
      }
      overview.next = onToday
        .sort(order === 'manual' ? compare('manual') : todayOrder(today))
        .slice(0, next)
        .map((task) => ({ id: task.id, title: task.title, overdue: isOverdue(task, today) }))
      return overview
    },

    /**
     * How far through today you are: what you finished today — from Today,
     * Later or anywhere — against that plus what is still on Today. So the
     * bar fills as the list empties, and a task pulled in from Later grows
     * the day instead of shrinking it.
     */
    async todayProgress(): Promise<TodayProgress> {
      const { today, doneToday } = await this.getWidgetOverview()
      return { done: doneToday, total: doneToday + today }
    },
  }
}

export type TasksService = ReturnType<typeof createTasksService>
