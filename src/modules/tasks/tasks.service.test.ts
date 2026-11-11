import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createLinkService } from '@/core/links/linkService'
import { addDays, parseDateKey, todayKey } from '@/core/utils/dates'
import { FOLDER_COLORS, TASKS_COLLECTION, type Task, type TaskPriority } from './schema'
import {
  createTasksService,
  donePerDay,
  doneStreak,
  isOverdue,
  nextFolderColor,
  whenOf,
  type TasksService,
} from './services/tasks.service'
import { splitFolderToken } from './utils/folderToken'

function service() {
  return createTasksService(createMemoryStorage())
}

/** A service plus raw access, for records only older clients write (legacy 'inbox'). */
function withStorage() {
  const storage = createMemoryStorage()
  return { tasks: createTasksService(storage), raw: storage.store<Task>(TASKS_COLLECTION) }
}

/** An undated Today task: one brought over from Later, or whose date was cleared in the editor. */
async function undatedToday(tasks: TasksService, title: string, priority?: TaskPriority): Promise<Task> {
  const captured = await tasks.captureTask({ title, priority })
  return tasks.updateTask(captured.id, { dueDate: undefined })
}

function task(overrides: Partial<Task>): Task {
  return {
    id: 't',
    userId: 'u',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    archived: false,
    title: 'task',
    description: '',
    status: 'active',
    priority: 3,
    tags: [],
    ...overrides,
  }
}

describe('task capture and editing', () => {
  it('captures with a title: on Today (active), normal priority', async () => {
    const tasks = service()
    const captured = await tasks.captureTask({ title: '  Ship the thing  ' })
    expect(captured.title).toBe('Ship the thing')
    expect(captured.status).toBe('active')
    expect(captured.priority).toBe(3)
    expect((await tasks.listTasks({ view: 'today' })).map((t) => t.id)).toEqual([captured.id])
  })

  it("captures onto Later with when: 'later', keeping a date", async () => {
    const tasks = service()
    const due = addDays(todayKey(), 3)
    const captured = await tasks.captureTask({ title: 'Renew passport', when: 'later', dueDate: due })
    expect(captured.status).toBe('planned')
    expect(captured.dueDate).toBe(due)
    expect(await tasks.listTasks({ view: 'today' })).toHaveLength(0)
    expect((await tasks.listTasks({ view: 'later' })).map((t) => t.id)).toEqual([captured.id])
  })

  it('rejects empty titles on capture and edit', async () => {
    const tasks = service()
    await expect(tasks.captureTask({ title: ' ' })).rejects.toThrow('needs a title')
    const captured = await tasks.captureTask({ title: 'ok' })
    await expect(tasks.updateTask(captured.id, { title: '' })).rejects.toThrow('needs a title')
  })

  it('stores only real YYYY-MM-DD dates — the lists compare them as text', async () => {
    const tasks = service()
    await expect(tasks.captureTask({ title: 'x', dueDate: '2026-10-5', when: 'later' })).rejects.toThrow('YYYY-MM-DD')
    await expect(tasks.captureTask({ title: 'x', dueDate: 'tomorrow' })).rejects.toThrow('YYYY-MM-DD')
    await expect(tasks.captureTask({ title: 'x', dueDate: '2026-02-31' })).rejects.toThrow('YYYY-MM-DD')
    const dated = await tasks.captureTask({ title: 'Dated', dueDate: '2026-10-05' })
    expect(dated.dueDate).toBe('2026-10-05')
    await expect(tasks.updateTask(dated.id, { dueDate: '10/05/2026' })).rejects.toThrow('YYYY-MM-DD')
    expect((await tasks.updateTask(dated.id, { dueDate: '' })).dueDate).toBeUndefined()
  })

  it('normalizes tags on edit', async () => {
    const tasks = service()
    const captured = await tasks.captureTask({ title: 'Tagged' })
    const updated = await tasks.updateTask(captured.id, { tags: [' home ', 'Home', 'errand'] })
    expect(updated.tags).toEqual(['home', 'errand'])
  })
})

describe('lifecycle', () => {
  it('completing sets completedAt; toggling reopens onto Today', async () => {
    const tasks = service()
    const captured = await tasks.captureTask({ title: 'Finish', when: 'later' })
    const done = await tasks.toggleComplete(captured.id)
    expect(done.status).toBe('completed')
    expect(done.completedAt).toBeTruthy()
    const reopened = await tasks.toggleComplete(captured.id)
    expect(reopened.status).toBe('active')
    expect(reopened.completedAt).toBeUndefined()
    expect(whenOf(reopened)).toBe('today')
  })

  it('archive keeps status; restore brings it back', async () => {
    const tasks = service()
    const captured = await tasks.captureTask({ title: 'Shelve', when: 'later' })
    const archived = await tasks.archiveTask(captured.id)
    expect(archived.archived).toBe(true)
    expect(archived.status).toBe('planned')
    expect(await tasks.listTasks({ view: 'all' })).toHaveLength(0)
    expect(await tasks.listTasks({ view: 'later' })).toHaveLength(0)
    await tasks.restoreTask(captured.id)
    expect(await tasks.listTasks({ view: 'later' })).toHaveLength(1)
  })

  it('moveToLater clears an arrived date so the task really leaves Today, and keeps a future one', async () => {
    const tasks = service()
    const today = todayKey()
    const dueToday = await tasks.captureTask({ title: 'due today', dueDate: today })
    const overdue = await tasks.captureTask({ title: 'overdue', dueDate: addDays(today, -2) })
    const future = await tasks.captureTask({ title: 'future', dueDate: addDays(today, 5) })
    const undated = await undatedToday(tasks, 'undated')

    for (const { id } of [dueToday, overdue, future, undated]) await tasks.moveToLater(id)

    expect((await tasks.getTask(dueToday.id))?.dueDate).toBeUndefined()
    expect((await tasks.getTask(overdue.id))?.dueDate).toBeUndefined()
    expect((await tasks.getTask(future.id))?.dueDate).toBe(addDays(today, 5))
    expect((await tasks.getTask(undated.id))?.dueDate).toBeUndefined()
    expect(await tasks.listTasks({ view: 'today' })).toHaveLength(0)
    expect(await tasks.listTasks({ view: 'later' })).toHaveLength(4)
  })

  it('moveToToday keeps the date', async () => {
    const tasks = service()
    const due = addDays(todayKey(), 4)
    const later = await tasks.captureTask({ title: 'someday soon', when: 'later', dueDate: due })
    const moved = await tasks.moveToToday(later.id)
    expect(moved.status).toBe('active')
    expect(moved.dueDate).toBe(due)
    expect(whenOf(moved)).toBe('today')
  })
})

describe('Today and Later', () => {
  it('whenOf: status decides, an arrived date brings Later back, legacy inbox reads as Today', () => {
    const today = '2026-09-25'
    expect(whenOf(task({ status: 'active' }), today)).toBe('today')
    expect(whenOf(task({ status: 'active', dueDate: '2026-12-01' }), today)).toBe('today')
    expect(whenOf(task({ status: 'inbox' }), today)).toBe('today')
    expect(whenOf(task({ status: 'planned' }), today)).toBe('later')
    expect(whenOf(task({ status: 'planned', dueDate: '2026-09-26' }), today)).toBe('later')
    expect(whenOf(task({ status: 'planned', dueDate: today }), today)).toBe('today')
    expect(whenOf(task({ status: 'planned', dueDate: '2026-09-01' }), today)).toBe('today')
    expect(whenOf(task({ status: 'completed' }), today)).toBe('done')
  })

  it('priority never decides the list', async () => {
    const tasks = service()
    await tasks.captureTask({ title: 'critical but later', priority: 1, when: 'later' })
    await tasks.captureTask({ title: 'lowest but today', priority: 5 })
    expect((await tasks.listTasks({ view: 'today' })).map((t) => t.title)).toEqual(['lowest but today'])
    expect((await tasks.listTasks({ view: 'later' })).map((t) => t.title)).toEqual(['critical but later'])
  })

  it('every open task is on exactly one of Today and Later; archived and done on neither', async () => {
    const { tasks, raw } = withStorage()
    const today = todayKey()
    await raw.create({ title: 'legacy inbox', description: '', status: 'inbox', priority: 2, tags: [] })
    for (const when of ['today', 'later'] as const) {
      for (const dueDate of [undefined, addDays(today, -1), today, addDays(today, 1)]) {
        for (const priority of [1, 3, 5] as const) {
          await tasks.captureTask({ title: `${when} ${dueDate ?? 'undated'} p${priority}`, when, dueDate, priority })
        }
      }
    }
    const archived = await tasks.captureTask({ title: 'archived' })
    await tasks.archiveTask(archived.id)
    const done = await tasks.captureTask({ title: 'done' })
    await tasks.toggleComplete(done.id)

    const onToday = (await tasks.listTasks({ view: 'today' })).map((t) => t.id)
    const onLater = (await tasks.listTasks({ view: 'later' })).map((t) => t.id)
    const open = (await tasks.listTasks({ view: 'all' })).map((t) => t.id)

    expect(open).toHaveLength(25)
    expect(onToday.filter((id) => onLater.includes(id))).toEqual([])
    expect([...onToday, ...onLater].sort()).toEqual([...open].sort())
    expect(open).not.toContain(archived.id)
    expect(open).not.toContain(done.id)
    // Later keeps only what is undated or in the future: 3 priorities × 2 dates.
    expect(onLater).toHaveLength(6)
  })

  it('Today puts overdue first, then due today, then priority', async () => {
    const tasks = service()
    const today = todayKey()
    await undatedToday(tasks, 'undated normal')
    await undatedToday(tasks, 'undated critical', 1)
    await tasks.captureTask({ title: 'due today low', priority: 4, dueDate: today })
    await tasks.captureTask({ title: 'overdue lowest', priority: 5, dueDate: addDays(today, -1) })
    await tasks.captureTask({ title: 'overdue critical', priority: 1, dueDate: addDays(today, -3) })
    // A Later task whose date has arrived is on Today like the rest.
    await tasks.captureTask({ title: 'arrived from later', priority: 3, when: 'later', dueDate: today })

    expect((await tasks.listTasks({ view: 'today' })).map((t) => t.title)).toEqual([
      'overdue critical',
      'overdue lowest',
      'arrived from later',
      'due today low',
      'undated critical',
      'undated normal',
    ])
  })

  it('Later is soonest date first, undated last, priority breaking ties', async () => {
    const tasks = service()
    const today = todayKey()
    await tasks.captureTask({ title: 'undated low', priority: 4, when: 'later' })
    await tasks.captureTask({ title: 'undated critical', priority: 1, when: 'later' })
    await tasks.captureTask({ title: 'next week', when: 'later', dueDate: addDays(today, 7) })
    await tasks.captureTask({ title: 'tomorrow', when: 'later', dueDate: addDays(today, 1) })
    expect((await tasks.listTasks({ view: 'later' })).map((t) => t.title)).toEqual([
      'tomorrow',
      'next week',
      'undated critical',
      'undated low',
    ])
  })

  it('priority sort puts critical first, then due date', async () => {
    const tasks = service()
    const today = todayKey()
    await tasks.captureTask({ title: 'normal due sooner', dueDate: today })
    await tasks.captureTask({ title: 'normal due later', dueDate: addDays(today, 2) })
    await tasks.captureTask({ title: 'critical', priority: 1 })
    const list = await tasks.listTasks({ view: 'all', sort: 'priority' })
    expect(list.map((t) => t.title)).toEqual(['critical', 'normal due sooner', 'normal due later'])
  })

  it('filters by list, priority, project, tag and searches text', async () => {
    const tasks = service()
    const project = await tasks.createProject('MyRoom')
    const a = await tasks.captureTask({ title: 'wire the widget', priority: 2, projectId: project.id })
    await tasks.updateTask(a.id, { tags: ['dev'] })
    await tasks.captureTask({ title: 'buy groceries', when: 'later' })

    expect((await tasks.listTasks({ view: 'all', when: 'today' })).map((t) => t.title)).toEqual(['wire the widget'])
    expect((await tasks.listTasks({ view: 'all', when: 'later' })).map((t) => t.title)).toEqual(['buy groceries'])
    expect(await tasks.listTasks({ view: 'all', priority: 2 })).toHaveLength(1)
    expect(await tasks.listTasks({ view: 'all', projectId: project.id })).toHaveLength(1)
    expect(await tasks.listTasks({ view: 'all', tag: 'DEV' })).toHaveLength(1)
    expect((await tasks.listTasks({ view: 'all', search: 'widget' }))[0].title).toBe('wire the widget')
    expect(await tasks.listTasks({ view: 'all', search: 'zzz' })).toHaveLength(0)
  })

  it('isOverdue is true only for past-due open tasks', async () => {
    const tasks = service()
    const today = todayKey()
    const late = await tasks.captureTask({ title: 'late', dueDate: addDays(today, -1) })
    expect(isOverdue(late)).toBe(true)
    const done = await tasks.setStatus(late.id, 'completed')
    expect(isOverdue(done)).toBe(false)
  })
})

describe("today's date on new Today tasks", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('a task added for Today is dated today; Later and a given date are left as they are', async () => {
    const tasks = service()
    const today = todayKey()
    expect((await tasks.captureTask({ title: 'quick add' })).dueDate).toBe(today)
    expect((await tasks.captureTask({ title: 'for today', when: 'today' })).dueDate).toBe(today)
    expect((await tasks.captureTask({ title: 'can wait', when: 'later' })).dueDate).toBeUndefined()
    const soon = addDays(today, 2)
    expect((await tasks.captureTask({ title: 'later, dated', when: 'later', dueDate: soon })).dueDate).toBe(soon)
    const past = addDays(today, -3)
    expect((await tasks.captureTask({ title: 'today, back-dated', dueDate: past })).dueDate).toBe(past)
  })

  it('only on creation: a cleared date stays cleared, a task brought over from Later stays undated', async () => {
    const tasks = service()
    const captured = await tasks.captureTask({ title: 'no date after all' })
    await tasks.updateTask(captured.id, { dueDate: undefined })
    await tasks.updateTask(captured.id, { title: 'renamed' })
    expect((await tasks.getTask(captured.id))?.dueDate).toBeUndefined()

    const later = await tasks.captureTask({ title: 'someday', when: 'later' })
    expect((await tasks.moveToToday(later.id)).dueDate).toBeUndefined()
  })

  it('the next day, one left undone reads as overdue and comes first on Today', async () => {
    const tasks = service()
    const today = todayKey()
    await undatedToday(tasks, 'undated, critical', 1)
    const slipped = await tasks.captureTask({ title: 'meant for today', priority: 4 })

    const tomorrow = parseDateKey(addDays(today, 1))
    tomorrow.setHours(12)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(tomorrow)
    await tasks.captureTask({ title: 'added tomorrow' })

    const list = await tasks.listTasks({ view: 'today' })
    expect(list.map((t) => t.title)).toEqual(['meant for today', 'added tomorrow', 'undated, critical'])
    expect(isOverdue(list[0])).toBe(true)
    expect((await tasks.getTask(slipped.id))?.dueDate).toBe(today)
    expect((await tasks.getWidgetOverview()).overdue).toBe(1)
  })
})

describe('My order', () => {
  const titles = (list: Task[]) => list.map((t) => t.title)

  it('tasks never dragged follow in the order they were added; a new one lands last', async () => {
    const tasks = service()
    const a = await tasks.captureTask({ title: 'A', priority: 5 })
    const b = await tasks.captureTask({ title: 'B', priority: 1 })
    const c = await tasks.captureTask({ title: 'C', when: 'later' })
    expect(titles(await tasks.listTasks({ view: 'all', sort: 'manual' }))).toEqual(['A', 'B', 'C'])

    await tasks.reorderTasks([c.id, a.id, b.id])
    await tasks.captureTask({ title: 'D' })
    expect(titles(await tasks.listTasks({ view: 'all', sort: 'manual' }))).toEqual(['C', 'A', 'B', 'D'])
    // The natural orders don't read it: Today stays by priority.
    expect(titles(await tasks.listTasks({ view: 'today' }))).toEqual(['B', 'D', 'A'])
  })

  it('writes contiguous places and leaves tasks whose place did not change alone', async () => {
    const { tasks, raw } = withStorage()
    const a = await tasks.captureTask({ title: 'A' })
    const b = await tasks.captureTask({ title: 'B' })
    const c = await tasks.captureTask({ title: 'C' })
    await tasks.reorderTasks([a.id, c.id, b.id])
    const placed = await Promise.all([a, b, c].map(async ({ id }) => (await raw.getById(id))!))
    expect(placed.map((t) => [t.title, t.orderIndex])).toEqual([
      ['A', 0],
      ['B', 2],
      ['C', 1],
    ])

    const untouched = (await raw.getById(a.id))!.updatedAt
    await tasks.reorderTasks([a.id, b.id, c.id])
    expect((await raw.getById(a.id))!.updatedAt).toBe(untouched)
    expect(titles(await tasks.listTasks({ view: 'all', sort: 'manual' }))).toEqual(['A', 'B', 'C'])
  })

  it("Today's part trades its own places: Later's keep theirs, done and archived ones are not written", async () => {
    const { tasks, raw } = withStorage()
    const one = await tasks.captureTask({ title: 'one' })
    const wait = await tasks.captureTask({ title: 'wait', when: 'later' })
    const two = await tasks.captureTask({ title: 'two' })
    const done = await tasks.captureTask({ title: 'done' })
    const shelved = await tasks.captureTask({ title: 'shelved' })
    await tasks.reorderTasks([one.id, wait.id, two.id, done.id, shelved.id])
    await tasks.toggleComplete(done.id)
    await tasks.archiveTask(shelved.id)
    const doneAt = (await raw.getById(done.id))!.updatedAt
    const shelvedAt = (await raw.getById(shelved.id))!.updatedAt

    await tasks.reorderTasks([two.id, one.id])
    expect(titles(await tasks.listTasks({ view: 'today', sort: 'manual' }))).toEqual(['two', 'one'])
    expect(titles(await tasks.listTasks({ view: 'all', sort: 'manual' }))).toEqual(['two', 'wait', 'one'])
    expect((await raw.getById(wait.id))!.orderIndex).toBe(1)
    expect((await raw.getById(done.id))!.updatedAt).toBe(doneAt)
    expect((await raw.getById(shelved.id))!.updatedAt).toBe(shelvedAt)
  })

  it('never loses or doubles a task: unknown ids are skipped, two quick reorders land in the last', async () => {
    const tasks = service()
    const a = await tasks.captureTask({ title: 'A' })
    const b = await tasks.captureTask({ title: 'B' })
    const c = await tasks.captureTask({ title: 'C' })
    await Promise.all([
      tasks.reorderTasks([b.id, a.id, c.id]),
      tasks.reorderTasks([c.id, 'deleted-elsewhere', b.id, a.id]),
    ])
    const list = await tasks.listTasks({ view: 'all', sort: 'manual' })
    expect(titles(list)).toEqual(['C', 'B', 'A'])
    expect(list.map((t) => t.orderIndex)).toEqual([0, 1, 2])
  })

  it('two surfaces dragging and adding at once keep every task once; the next drag straightens the order', async () => {
    const storage = createMemoryStorage()
    // The window and the wallpaper: one dataset, separate realms, so no shared queue between them.
    const onWindow = createTasksService(storage)
    const onWallpaper = createTasksService({ ...storage })
    const a = await onWindow.captureTask({ title: 'A' })
    const b = await onWindow.captureTask({ title: 'B' })
    const c = await onWindow.captureTask({ title: 'C' })
    await Promise.all([
      onWindow.reorderTasks([c.id, b.id, a.id]),
      onWallpaper.reorderTasks([b.id, a.id, c.id]),
      onWallpaper.captureTask({ title: 'D' }),
    ])
    const raced = await onWindow.listTasks({ view: 'all', sort: 'manual' })
    expect(titles(raced).sort()).toEqual(['A', 'B', 'C', 'D'])

    await onWallpaper.reorderTasks(raced.map((t) => t.id))
    const settled = await onWindow.listTasks({ view: 'all', sort: 'manual' })
    expect(titles(settled)).toEqual(titles(raced))
    expect(settled.map((t) => t.orderIndex)).toEqual([0, 1, 2, 3])
  })
})

describe('folders', () => {
  it('names them trimmed, lists them by name, and rejects a blank name', async () => {
    const tasks = service()
    expect((await tasks.createProject('  Garage  ')).title).toBe('Garage')
    await tasks.createProject('admin')
    await tasks.createProject('Books')
    expect((await tasks.listProjects()).map((folder) => folder.title)).toEqual(['admin', 'Books', 'Garage'])
    await expect(tasks.createProject('  ')).rejects.toThrow('needs a name')
    const [first] = await tasks.listProjects()
    await expect(tasks.updateProject(first.id, { title: ' ' })).rejects.toThrow('needs a name')
  })

  it('gives each new folder a colour no folder wears yet, then the least worn', async () => {
    const tasks = service()
    const colours = []
    for (let i = 0; i < FOLDER_COLORS.length + 1; i += 1) colours.push((await tasks.createProject(`f${i}`)).color)
    expect(colours.slice(0, -1)).toEqual(FOLDER_COLORS.map((color) => color.value))
    expect(colours.at(-1)).toBe(FOLDER_COLORS[0].value)
    expect(nextFolderColor(['#3D6CB4', undefined])).toBe(FOLDER_COLORS[1].value)
    expect((await tasks.createProject('picked', '#123456')).color).toBe('#123456')
  })

  it('renames and recolours', async () => {
    const tasks = service()
    const folder = await tasks.createProject('Hmoe')
    const updated = await tasks.updateProject(folder.id, { title: ' Home ', color: FOLDER_COLORS[3].value })
    expect(updated).toMatchObject({ title: 'Home', color: FOLDER_COLORS[3].value })
  })

  it('deleting one keeps its tasks without a folder — or takes them all with it', async () => {
    const tasks = service()
    const work = await tasks.createProject('Work')
    const home = await tasks.createProject('Home')
    const open = await tasks.captureTask({ title: 'open', projectId: work.id })
    const done = await tasks.captureTask({ title: 'done', projectId: work.id })
    await tasks.toggleComplete(done.id)
    const shelved = await tasks.captureTask({ title: 'shelved', projectId: work.id })
    await tasks.archiveTask(shelved.id)
    const elsewhere = await tasks.captureTask({ title: 'elsewhere', projectId: home.id })
    expect(await tasks.countInProject(work.id)).toBe(3)

    await tasks.deleteProject(work.id, { withTasks: false })
    expect(await tasks.getProject(work.id)).toBeUndefined()
    for (const id of [open.id, done.id, shelved.id]) expect((await tasks.getTask(id))?.projectId).toBeUndefined()
    expect((await tasks.getTask(elsewhere.id))?.projectId).toBe(home.id)

    const late = await tasks.captureTask({ title: 'late', projectId: home.id })
    await tasks.deleteProject(home.id, { withTasks: true })
    expect(await tasks.getTask(elsewhere.id)).toBeUndefined()
    expect(await tasks.getTask(late.id)).toBeUndefined()
    expect(await tasks.getTask(open.id)).toBeDefined()
  })

  it('a deleted task takes its links with it, alone or with its folder', async () => {
    const storage = createMemoryStorage()
    const tasks = createTasksService(storage)
    const links = createLinkService(storage)
    const goal = { module: 'goals', type: 'goal', id: 'g1' }
    const ref = (id: string) => ({ module: 'tasks', type: 'task', id })
    const folder = await tasks.createProject('Trip')
    const alone = await tasks.captureTask({ title: 'Book flights' })
    const filed = await tasks.captureTask({ title: 'Pack', projectId: folder.id })
    const kept = await tasks.captureTask({ title: 'Renew passport' })
    for (const task of [alone, filed, kept]) await links.create(ref(task.id), goal)

    await tasks.deleteTask(alone.id)
    await tasks.deleteProject(folder.id, { withTasks: true })
    expect((await links.listFor(goal)).map((link) => link.fromId)).toEqual([kept.id])
  })

  it("files a capture by '#Folder name' and takes the token out of the title", async () => {
    const tasks = service()
    const side = await tasks.createProject('Side project')
    const home = await tasks.createProject('Home')
    expect(await tasks.captureTask({ title: 'Call the plumber #home' })).toMatchObject({
      title: 'Call the plumber',
      projectId: home.id,
    })
    expect(await tasks.captureTask({ title: '#Side project sketch the logo' })).toMatchObject({
      title: 'sketch the logo',
      projectId: side.id,
    })
    // Typed last, the token wins over the folder picked beside the field.
    expect((await tasks.captureTask({ title: 'Fix the tap #Home', projectId: side.id })).projectId).toBe(home.id)
    // No such folder: the title stays as typed.
    expect(await tasks.captureTask({ title: 'Reply to issue #42' })).toMatchObject({ title: 'Reply to issue #42' })
    expect((await tasks.captureTask({ title: 'Reply to issue #42' })).projectId).toBeUndefined()
  })
})

describe('folder tokens', () => {
  const folders = [
    { id: 'side', name: 'Side' },
    { id: 'side-project', name: 'Side project' },
    { id: 'home', name: 'Home' },
  ]
  it('takes the longest folder name that fits, in any case, wherever it stands', () => {
    expect(splitFolderToken('logo #side project', folders)).toEqual({ text: 'logo', folderId: 'side-project' })
    expect(splitFolderToken('#SIDE logo', folders)).toEqual({ text: 'logo', folderId: 'side' })
    expect(splitFolderToken('buy  milk #home  today', folders)).toEqual({ text: 'buy  milk today', folderId: 'home' })
  })

  it("needs a space or the line's ends around it, and a folder that exists", () => {
    expect(splitFolderToken('C#home', folders)).toEqual({ text: 'C#home' })
    expect(splitFolderToken('#homework', folders)).toEqual({ text: '#homework' })
    expect(splitFolderToken('issue #42 #home', folders)).toEqual({ text: 'issue #42', folderId: 'home' })
  })

  it('leaves a line that is nothing but the token as it is', () => {
    expect(splitFolderToken('  #Home ', folders)).toEqual({ text: '#Home' })
    expect(splitFolderToken('#home.', folders)).toEqual({ text: '#home.' })
  })

  it('takes a token a closing mark follows, and keeps the mark', () => {
    expect(splitFolderToken('Call the plumber #home.', folders)).toEqual({ text: 'Call the plumber.', folderId: 'home' })
    expect(splitFolderToken('Fix the tap #home, then rest', folders)).toEqual({
      text: 'Fix the tap, then rest',
      folderId: 'home',
    })
  })

  it("counts on the line's own letters, so one that lowercases longer shifts nothing", () => {
    expect(splitFolderToken('İzmir trip #home', folders)).toEqual({ text: 'İzmir trip', folderId: 'home' })
    const cities = [{ id: 'ist', name: 'İstanbul' }]
    expect(splitFolderToken('ferry #İstanbul tickets', cities)).toEqual({ text: 'ferry tickets', folderId: 'ist' })
  })
})

describe('dashboard insight', () => {
  const at = (key: string, hour = 12) => {
    const date = parseDateKey(key)
    date.setHours(hour)
    return date.toISOString()
  }
  const done = (id: string, key: string, extra: Partial<Task> = {}) =>
    task({ id, status: 'completed', completedAt: at(key), ...extra })

  it('counts tasks finished per local day, oldest first and today last, archived ones too', () => {
    const today = '2026-11-10'
    const list = [
      done('a', today),
      done('b', today, { archived: true }),
      done('c', '2026-11-08'),
      done('d', '2026-10-01'),
      // Reopened since: no longer done.
      task({ id: 'e', status: 'active', completedAt: undefined }),
    ]
    const days = donePerDay(list, 3, today)
    expect(days).toEqual([
      { key: '2026-11-08', count: 1 },
      { key: '2026-11-09', count: 0 },
      { key: '2026-11-10', count: 2 },
    ])
    expect(donePerDay(list, 14, today)).toHaveLength(14)
  })

  it("counts the streak back from today — or from yesterday while today has nothing yet", () => {
    const today = '2026-11-10'
    expect(doneStreak([done('a', today), done('b', '2026-11-09'), done('c', '2026-11-07')], today)).toBe(2)
    expect(doneStreak([done('b', '2026-11-09'), done('c', '2026-11-08')], today)).toBe(2)
    expect(doneStreak([done('c', '2026-11-08')], today)).toBe(0)
    expect(doneStreak([], today)).toBe(0)
  })

  it("counts what is open, due today and overdue by the lists' own rules", async () => {
    const { tasks } = withStorage()
    const today = todayKey()
    await tasks.captureTask({ title: 'today' })
    await undatedToday(tasks, 'brought over undated')
    await tasks.captureTask({ title: 'next week', when: 'later', dueDate: addDays(today, 7) })
    await tasks.captureTask({ title: 'arrived from later', when: 'later', dueDate: today })
    await tasks.captureTask({ title: 'late', dueDate: addDays(today, -2) })
    await tasks.captureTask({ title: 'waiting', when: 'later' })
    const finished = await tasks.captureTask({ title: 'finished' })
    await tasks.toggleComplete(finished.id)
    const shelved = await tasks.captureTask({ title: 'shelved' })
    await tasks.archiveTask(shelved.id)
    // On Today, but its deadline is next week: open, not due today.
    const pulled = await tasks.captureTask({ title: 'pulled forward', when: 'later', dueDate: addDays(today, 5) })
    await tasks.moveToToday(pulled.id)

    const insight = await tasks.getInsight()
    expect(insight).toMatchObject({ open: 7, dueToday: 3, overdue: 1, streak: 1 })
    expect(insight.donePerDay).toHaveLength(14)
    expect(insight.donePerDay.at(-1)).toEqual({ key: today, count: 1 })
  })
})

describe('widget overview', () => {
  it('counts Today by the Today rule, its overdue share, and Later', async () => {
    const { tasks, raw } = withStorage()
    const today = todayKey()
    await tasks.captureTask({ title: 'undated today' })
    await tasks.captureTask({ title: 'late', priority: 1, dueDate: addDays(today, -1) })
    await tasks.captureTask({ title: 'arrived', when: 'later', dueDate: today })
    await raw.create({ title: 'legacy inbox', description: '', status: 'inbox', priority: 3, tags: [] })
    await tasks.captureTask({ title: 'waiting', when: 'later' })
    await tasks.captureTask({ title: 'next week', when: 'later', dueDate: addDays(today, 7) })
    const done = await tasks.captureTask({ title: 'done', priority: 1 })
    await tasks.toggleComplete(done.id)
    const shelved = await tasks.captureTask({ title: 'shelved' })
    await tasks.archiveTask(shelved.id)

    const overview = await tasks.getWidgetOverview()
    expect(overview).toMatchObject({ today: 4, overdue: 1, later: 2, doneToday: 1 })
    expect(overview.today).toBe((await tasks.listTasks({ view: 'today' })).length)
  })

  it("names what's next: the first three on Today, in the Today tab's order", async () => {
    const { tasks } = withStorage()
    const today = todayKey()
    await tasks.captureTask({ title: 'first' })
    await tasks.captureTask({ title: 'second' })
    await tasks.captureTask({ title: 'late', dueDate: addDays(today, -1) })
    await tasks.captureTask({ title: 'urgent', priority: 1 })
    await tasks.captureTask({ title: 'waiting', when: 'later' })

    // Its own order: overdue first, then priority, then newest.
    const natural = (await tasks.getWidgetOverview()).next
    expect(natural).toEqual(
      (await tasks.listTasks({ view: 'today' })).slice(0, 3).map((task) => ({
        id: task.id,
        title: task.title,
        overdue: task.title === 'late',
      })),
    )
    expect(natural.map((task) => task.title).slice(0, 2)).toEqual(['late', 'urgent'])
    expect(natural[0].overdue).toBe(true)

    // My order: never dragged, so as they were added.
    const manual = await tasks.getWidgetOverview({ order: 'manual' })
    expect(manual.next[0].title).toBe('first')
    expect(manual.next).toHaveLength(3)
  })

  it("measures today's progress: finished today against that plus what is still on Today", async () => {
    const { tasks, raw } = withStorage()
    const a = await tasks.captureTask({ title: 'a' })
    await tasks.captureTask({ title: 'b' })
    const fromLater = await tasks.captureTask({ title: 'from later', when: 'later' })
    await tasks.captureTask({ title: 'still later', when: 'later' })
    expect(await tasks.todayProgress()).toEqual({ done: 0, total: 2 })

    await tasks.toggleComplete(a.id)
    // Finished from Later counts for today too.
    await tasks.toggleComplete(fromLater.id)
    expect(await tasks.todayProgress()).toEqual({ done: 2, total: 3 })

    // Finished yesterday is not today's.
    await raw.create({
      title: 'yesterday',
      description: '',
      status: 'completed',
      priority: 3,
      tags: [],
      completedAt: new Date(Date.now() - 86_400_000 * 2).toISOString(),
    })
    expect(await tasks.todayProgress()).toEqual({ done: 2, total: 3 })

    // Reopening takes it back off the done side and onto Today.
    await tasks.toggleComplete(a.id)
    expect(await tasks.todayProgress()).toEqual({ done: 1, total: 3 })
  })

  it("archiving a task finished today doesn't take it off today's progress", async () => {
    const { tasks } = withStorage()
    const a = await tasks.captureTask({ title: 'a' })
    await tasks.captureTask({ title: 'b' })
    await tasks.toggleComplete(a.id)
    await tasks.archiveTask(a.id)
    expect(await tasks.todayProgress()).toEqual({ done: 1, total: 2 })
  })
})
