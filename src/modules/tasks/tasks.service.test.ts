import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { addDays, todayKey } from '@/core/utils/dates'
import { createTasksService, isOverdue } from './services/tasks.service'

function service() {
  return createTasksService(createMemoryStorage())
}

describe('task capture and editing', () => {
  it('captures with a title: inbox, normal priority', async () => {
    const tasks = service()
    const task = await tasks.captureTask({ title: '  Ship the thing  ' })
    expect(task.title).toBe('Ship the thing')
    expect(task.status).toBe('inbox')
    expect(task.priority).toBe(3)
  })

  it('rejects empty titles on capture and edit', async () => {
    const tasks = service()
    await expect(tasks.captureTask({ title: ' ' })).rejects.toThrow('needs a title')
    const task = await tasks.captureTask({ title: 'ok' })
    await expect(tasks.updateTask(task.id, { title: '' })).rejects.toThrow('needs a title')
  })

  it('normalizes tags on edit', async () => {
    const tasks = service()
    const task = await tasks.captureTask({ title: 'Tagged' })
    const updated = await tasks.updateTask(task.id, { tags: [' home ', 'Home', 'errand'] })
    expect(updated.tags).toEqual(['home', 'errand'])
  })
})

describe('lifecycle', () => {
  it('completing sets completedAt; toggling reopens to active', async () => {
    const tasks = service()
    const task = await tasks.captureTask({ title: 'Finish' })
    const done = await tasks.toggleComplete(task.id)
    expect(done.status).toBe('completed')
    expect(done.completedAt).toBeTruthy()
    const reopened = await tasks.toggleComplete(task.id)
    expect(reopened.status).toBe('active')
    expect(reopened.completedAt).toBeUndefined()
  })

  it('archive keeps status; restore brings it back', async () => {
    const tasks = service()
    const task = await tasks.captureTask({ title: 'Shelve' })
    await tasks.setStatus(task.id, 'planned')
    const archived = await tasks.archiveTask(task.id)
    expect(archived.archived).toBe(true)
    expect(archived.status).toBe('planned')
    expect(await tasks.listTasks({ view: 'all' })).toHaveLength(0)
    await tasks.restoreTask(task.id)
    expect(await tasks.listTasks({ view: 'all' })).toHaveLength(1)
  })
})

describe('views and focus', () => {
  it('today shows active, high-priority, and due tasks only', async () => {
    const tasks = service()
    const today = todayKey()
    const active = await tasks.captureTask({ title: 'active task' })
    await tasks.setStatus(active.id, 'active')
    await tasks.captureTask({ title: 'critical inbox task', priority: 1 })
    const due = await tasks.captureTask({ title: 'due task' })
    await tasks.updateTask(due.id, { dueDate: today })
    const overdue = await tasks.captureTask({ title: 'overdue task' })
    await tasks.updateTask(overdue.id, { dueDate: addDays(today, -3) })
    await tasks.captureTask({ title: 'someday idea', priority: 5 })
    const future = await tasks.captureTask({ title: 'future task' })
    await tasks.updateTask(future.id, { dueDate: addDays(today, 7) })

    const titles = (await tasks.listTasks({ view: 'today' })).map((t) => t.title)
    expect(titles).toContain('active task')
    expect(titles).toContain('critical inbox task')
    expect(titles).toContain('due task')
    expect(titles).toContain('overdue task')
    expect(titles).not.toContain('someday idea')
    expect(titles).not.toContain('future task')
  })

  it('priority sort puts critical first, then due date', async () => {
    const tasks = service()
    const today = todayKey()
    const b = await tasks.captureTask({ title: 'normal due sooner' })
    await tasks.updateTask(b.id, { dueDate: today })
    const c = await tasks.captureTask({ title: 'normal due later' })
    await tasks.updateTask(c.id, { dueDate: addDays(today, 2) })
    await tasks.captureTask({ title: 'critical', priority: 1 })
    const list = await tasks.listTasks({ view: 'all', sort: 'priority' })
    expect(list.map((t) => t.title)).toEqual(['critical', 'normal due sooner', 'normal due later'])
  })

  it('filters by status, priority, project, tag and searches text', async () => {
    const tasks = service()
    const project = await tasks.createProject('MyRoom')
    const a = await tasks.captureTask({ title: 'wire the widget', priority: 2, projectId: project.id })
    await tasks.updateTask(a.id, { tags: ['dev'] })
    await tasks.setStatus(a.id, 'active')
    await tasks.captureTask({ title: 'buy groceries' })

    expect(await tasks.listTasks({ view: 'all', status: 'active' })).toHaveLength(1)
    expect(await tasks.listTasks({ view: 'all', priority: 2 })).toHaveLength(1)
    expect(await tasks.listTasks({ view: 'all', projectId: project.id })).toHaveLength(1)
    expect(await tasks.listTasks({ view: 'all', tag: 'DEV' })).toHaveLength(1)
    expect((await tasks.listTasks({ view: 'all', search: 'widget' }))[0].title).toBe('wire the widget')
    expect(await tasks.listTasks({ view: 'all', search: 'zzz' })).toHaveLength(0)
  })

  it('isOverdue is true only for past-due open tasks', async () => {
    const tasks = service()
    const today = todayKey()
    const task = await tasks.captureTask({ title: 'late' })
    const withDue = await tasks.updateTask(task.id, { dueDate: addDays(today, -1) })
    expect(isOverdue(withDue)).toBe(true)
    const done = await tasks.setStatus(task.id, 'completed')
    expect(isOverdue(done)).toBe(false)
  })
})

describe('projects', () => {
  it('summarizes open and done counts per project', async () => {
    const tasks = service()
    const project = await tasks.createProject('  Garage  ')
    expect(project.title).toBe('Garage')
    const one = await tasks.captureTask({ title: 'one', projectId: project.id })
    await tasks.captureTask({ title: 'two', projectId: project.id })
    await tasks.captureTask({ title: 'unrelated' })
    await tasks.toggleComplete(one.id)
    const [summary] = await tasks.projectSummaries()
    expect(summary.openCount).toBe(1)
    expect(summary.doneCount).toBe(1)
  })

  it('rejects unnamed projects', async () => {
    await expect(service().createProject('  ')).rejects.toThrow('needs a title')
  })
})

describe('widget overview', () => {
  it('counts due-today (incl. overdue), open, and critical', async () => {
    const tasks = service()
    const today = todayKey()
    const due = await tasks.captureTask({ title: 'due' })
    await tasks.updateTask(due.id, { dueDate: today })
    const late = await tasks.captureTask({ title: 'late', priority: 1 })
    await tasks.updateTask(late.id, { dueDate: addDays(today, -1) })
    const done = await tasks.captureTask({ title: 'done', priority: 1 })
    await tasks.toggleComplete(done.id)

    const overview = await tasks.getWidgetOverview()
    expect(overview.dueToday).toBe(2)
    expect(overview.openCount).toBe(2)
    expect(overview.criticalCount).toBe(1)
  })
})
