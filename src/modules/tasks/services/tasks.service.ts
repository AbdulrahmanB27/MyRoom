import { removeLinksFor } from '@/core/links/linkService'
import { inTurn } from '@/core/storage/writeQueue'
import { addDays, dateKey, parseDateKey, todayKey } from '@/core/utils/dates'
import { byManualOrder, reorderPlan } from '@/core/utils/manualOrder'
import { normalizeTags } from '@/core/utils/tags'
import type { StorageInterface } from '@/core/types'
import { createTasksRepository } from '../storage/tasks.repository'
import { FOLDER_COLORS, TASKS_COLLECTION, type Project, type Task, type TaskPriority, type TaskStatus } from '../schema'
import type { ListOrder } from '../settings'
import { splitFolderToken } from '../utils/folderToken'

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

/** One day of the dashboard's bars: its 'YYYY-MM-DD' and the tasks finished that day. */
export interface DayCount {
  key: string
  count: number
}

/** The dashboard's numbers for Tasks (its insight and its key-number tile). */
export interface TasksInsight {
  /** Tasks finished each day, oldest first, today last. */
  donePerDay: DayCount[]
  /** Open tasks, on Today and on Later. */
  open: number
  /** What Today asks of today, overdue aside: its tasks dated today, and those brought over undated. */
  dueToday: number
  /** Open tasks whose date has passed — all of them on Today. */
  overdue: number
  /** Days in a row with something finished, up to today (see doneStreak). */
  streak: number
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

/** The local day a done task was finished, or undefined (open, or reopened since). */
function doneDay(task: Task): string | undefined {
  return task.status === 'completed' && task.completedAt ? dateKey(new Date(task.completedAt)) : undefined
}

/**
 * Tasks finished on each of the last `days` days, oldest first and today
 * last — archived ones too: work done stays done, filed away or not.
 */
export function donePerDay(tasks: Task[], days: number, today = todayKey()): DayCount[] {
  const counts = new Map<string, number>()
  for (const task of tasks) {
    const day = doneDay(task)
    if (day) counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  return Array.from({ length: days }, (_, index) => {
    const key = addDays(today, index - days + 1)
    return { key, count: counts.get(key) ?? 0 }
  })
}

/**
 * Days in a row, ending today, with at least one task finished. A day not
 * over yet doesn't break it: with nothing done today so far, the run
 * counts back from yesterday.
 */
export function doneStreak(tasks: Task[], today = todayKey()): number {
  const days = new Set(tasks.map(doneDay).filter(Boolean))
  let day = days.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (days.has(day)) {
    streak += 1
    day = addDays(day, -1)
  }
  return streak
}

/**
 * The colour a new folder gets: the first of FOLDER_COLORS no folder wears
 * yet — once all are worn, the least worn — so folders made one after
 * another tell apart at a glance.
 */
export function nextFolderColor(worn: (string | undefined)[]): string {
  const uses = (color: string) => worn.filter((other) => other?.toLowerCase() === color.toLowerCase()).length
  let pick: string = FOLDER_COLORS[0].value
  for (const { value } of FOLDER_COLORS) if (uses(value) < uses(pick)) pick = value
  return pick
}

/** Folders by name, as every list of them shows them. */
const byTitle = (a: Project, b: Project) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })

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

  /** The folders on offer: not archived, by name. */
  async function listProjects(): Promise<Project[]> {
    return (await repository.listProjects(false)).sort(byTitle)
  }

  return {
    listTasks,
    getTask: repository.getTask,

    /**
     * Quick capture: a title is enough. Lands on Today unless told Later;
     * normal priority. A task for Today is dated today unless a date is
     * given — every way in (quick add, the hub's quick add, `n`, the MCP
     * server) comes through here, so they all agree. Left undone, it reads
     * as overdue tomorrow and comes first on Today then. '#Folder name' in
     * the title files it in that folder (splitFolderToken) — over a folder
     * picked beside the field, since it was typed last — and leaves the title.
     */
    async captureTask(input: {
      title: string
      priority?: TaskPriority
      projectId?: string
      dueDate?: string
      when?: TaskWhen
    }): Promise<Task> {
      let title = input.title.trim()
      let projectId = input.projectId
      if (title.includes('#')) {
        const folders = (await listProjects()).map((folder) => ({ id: folder.id, name: folder.title }))
        const token = splitFolderToken(title, folders)
        title = token.text
        projectId = token.folderId ?? projectId
      }
      if (!title) throw new Error('a task needs a title')
      const later = input.when === 'later'
      return repository.createTask({
        title,
        description: '',
        status: later ? 'planned' : 'active',
        priority: input.priority ?? 3,
        tags: [],
        projectId,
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
    /** For good, from anywhere — archived or not, and its links with it. The UI asks first, naming the task. */
    async deleteTask(id: string): Promise<void> {
      await repository.deleteTask(id)
      await removeLinksFor(storage, 'tasks', [id])
    },

    // Folders. The records are Projects (schema.ts); "folder" is the word the UI uses.
    listProjects,
    getProject: repository.getProject,
    /** A new folder, in the next colour no folder wears yet unless one is given. */
    async createProject(title: string, color?: string): Promise<Project> {
      const clean = title.trim()
      if (!clean) throw new Error('a folder needs a name')
      const worn = (await repository.listProjects(false)).map((folder) => folder.color)
      return repository.createProject({
        title: clean,
        description: '',
        status: 'active',
        tags: [],
        color: color ?? nextFolderColor(worn),
      })
    },
    /** Rename or recolour. */
    async updateProject(id: string, patch: Partial<Pick<Project, 'title' | 'color'>>): Promise<Project> {
      const clean = { ...patch }
      if (clean.title !== undefined) {
        clean.title = clean.title.trim()
        if (!clean.title) throw new Error('a folder needs a name')
      }
      return repository.updateProject(id, clean)
    },
    /** Back onto the folder lists — for a folder an older client archived. */
    restoreProject: (id: string) => repository.archiveProject(id, false),

    /** Every task a folder holds — open, done and archived: what deleting it keeps or takes. */
    async countInProject(id: string): Promise<number> {
      return (await repository.listTasks(true)).filter((task) => task.projectId === id).length
    },

    /**
     * A folder, for good. `withTasks`: every task in it goes too, done and
     * archived ones included; otherwise they stay, without a folder. The
     * tasks are seen to first, so a delete cut short leaves the folder,
     * never tasks filed in nothing.
     */
    async deleteProject(id: string, { withTasks }: { withTasks: boolean }): Promise<void> {
      await inTurn(storage, TASKS_COLLECTION, async () => {
        const own = (await repository.listTasks(true)).filter((task) => task.projectId === id)
        await Promise.all(
          own.map((task) =>
            withTasks ? repository.deleteTask(task.id) : repository.updateTask(task.id, { projectId: undefined }),
          ),
        )
        if (withTasks) await removeLinksFor(storage, 'tasks', own.map((task) => task.id))
      })
      await repository.deleteProject(id)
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
     * What Today will ask on `day`, as the tasks stand now — the Today
     * tab's rule read for that day: the titles in Today's own order, and
     * how many of them are overdue by then. What the morning's reminder says.
     */
    async getDayLoad(day: string): Promise<{ titles: string[]; overdue: number }> {
      const onDay = (await repository.listTasks(false)).filter((task) => whenOf(task, day) === 'today')
      return {
        titles: onDay.sort(todayOrder(day)).map((task) => task.title),
        overdue: onDay.filter((task) => isOverdue(task, day)).length,
      }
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

    /** The dashboard's numbers: done per day over the last `days`, what is open, due and overdue, the streak. */
    async getInsight({ days = 14 }: { days?: number } = {}): Promise<TasksInsight> {
      const today = todayKey()
      const all = await repository.listTasks(true)
      const insight: TasksInsight = {
        donePerDay: donePerDay(all, days, today),
        open: 0,
        dueToday: 0,
        overdue: 0,
        streak: doneStreak(all, today),
      }
      for (const task of all) {
        if (task.archived || task.status === 'completed') continue
        insight.open += 1
        if (isOverdue(task, today)) insight.overdue += 1
        // On Today and due today or undated — one brought over with a later deadline isn't due yet.
        else if (whenOf(task, today) === 'today' && (!task.dueDate || task.dueDate === today)) insight.dueToday += 1
      }
      return insight
    },
  }
}

export type TasksService = ReturnType<typeof createTasksService>
