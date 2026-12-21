import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { tasksSync } from '@/modules/tasks/services/sync'
import { createTasksRepository } from '@/modules/tasks/storage/tasks.repository'
import { calendarSync } from '@/modules/calendar/services/sync'
import { createCalendarRepository } from '@/modules/calendar/storage/calendar.repository'
import type { Request, Source } from './provider'
import { commit, review, type Context } from './sync'

function fixture() {
  const storage = createMemoryStorage()
  const source: Source = { service: 'googleTasks', id: 'list', account: 'person', name: 'Work' }
  const item = { id: 'remote', title: 'Draft #Plan', notes: 'first', status: 'needsAction', etag: '"1"' }
  const writes: Parameters<Request>[2][] = []
  const request: Request = async (_, path, options) => {
    if (options) {
      writes.push(options)
      Object.assign(item, options.body, { etag: '"2"' })
    }
    return path.includes('?') ? { items: item.id ? [item] : [] } : { ...item }
  }
  const context: Context = { storage, planner: tasksSync, source, request }
  const repo = createTasksRepository(storage)
  async function linked() {
    const { remote } = await review(context)
    await commit(context, { type: 'import', remote: remote[0] })
    return (await review(context)).pairs[0].link.localId
  }
  return { context, repo, writes, item, linked }
}

describe('linked planner sync', () => {
  it('keeps folder syntax literal and undated imports undated, then updates both directions without leaking local fields', async () => {
    const { context, repo, writes, item, linked } = fixture()
    const id = await linked()
    const local = await repo.getTask(id)
    expect(local?.title).toBe('Draft #Plan')
    expect(local?.dueDate).toBeUndefined()
    expect(local?.projectId).toBeUndefined()
    await repo.updateTask(id, { title: 'Revised', priority: 1, tags: ['private'], orderIndex: 5 })
    const push = (await review(context)).pairs[0]
    expect(push.state).toBe('push')
    await commit(context, { type: 'push', pair: push })
    expect(writes).toEqual([{ method: 'PATCH', body: { title: 'Revised' }, headers: { 'If-Match': '"1"' } }])
    expect((await review(context)).pairs[0].state).toBe('matched')
    Object.assign(item, { notes: 'New notes', status: 'completed', completed: '2026-01-01T01:02:03Z' })
    const pull = (await review(context)).pairs[0]
    expect(pull.state).toBe('pull')
    await commit(context, { type: 'pull', pair: pull })
    expect(await repo.getTask(id)).toMatchObject({
      description: 'New notes', status: 'completed', completedAt: '2026-01-01T01:02:03.000Z',
      priority: 1, tags: ['private'], orderIndex: 5,
    })
    expect((await review(context)).pairs[0].state).toBe('matched')
  })

  it('compares two edits, rejects a stale conflict decision, and applies the chosen copy only after another check', async () => {
    const { context, repo, item, writes, linked } = fixture()
    const id = await linked()
    await repo.updateTask(id, { title: 'local edit' })
    item.title = 'remote edit'
    const first = (await review(context)).pairs[0]
    expect(first.state).toBe('conflict')
    expect(writes).toHaveLength(0)
    item.title = 'changed after preview'
    await expect(commit(context, { type: 'push', pair: first })).rejects.toThrow('changed')
    const second = (await review(context)).pairs[0]
    await repo.updateTask(id, { title: 'another edit' })
    await expect(commit(context, { type: 'pull', pair: second })).rejects.toThrow('changed')
    expect(writes).toHaveLength(0)
    await commit(context, { type: 'pull', pair: (await review(context)).pairs[0] })
    expect((await repo.getTask(id))?.title).toBe('changed after preview')
    expect((await review(context)).pairs[0].state).toBe('matched')
  })

  it('links existing copies without writing either, isolates accounts and lists, and only unlinks on request', async () => {
    const { context, repo, item, writes } = fixture()
    const task = await repo.createTask({ title: 'local', description: '', priority: 3, tags: [], status: 'active' })
    const { local, remote } = await review(context)
    await commit(context, { type: 'link', local: local[0], remote: remote[0] })
    expect((await review(context)).pairs[0].state).toBe('conflict')
    for (const variation of [{ account: 'other' }, { id: 'other' }]) {
      expect((await review({ ...context, source: { ...context.source, ...variation } })).pairs).toEqual([])
    }
    item.id = ''
    const paused = (await review(context)).pairs[0]
    expect(paused.state).toBe('paused')
    await expect(commit(context, { type: 'push', pair: paused })).rejects.toThrow('changed')
    await commit(context, { type: 'unlink', pair: paused })
    expect(await repo.getTask(task.id)).toEqual(task)
    expect((await review(context)).pairs).toHaveLength(0)
    expect(writes).toHaveLength(0)
  })

  it('prevents double imports and pauses on archive or failed conditional update', async () => {
    const { context, repo, writes } = fixture()
    const [remote] = (await review(context)).remote
    const results = await Promise.allSettled([commit(context, { type: 'import', remote }), commit(context, { type: 'import', remote })])
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected'])
    const [local] = await repo.listTasks()
    await repo.updateTask(local.id, { title: 'new' })
    const pair = (await review(context)).pairs[0]
    const request: Request = async (key, path, options) => {
      if (options) throw new Error('412')
      return context.request(key, path)
    }
    await expect(commit({ ...context, request }, { type: 'push', pair })).rejects.toThrow('412')
    expect((await review(context)).pairs[0].state).toBe('push')
    await repo.archiveTask(local.id)
    expect((await review(context)).pairs[0].state).toBe('paused')
    expect(writes).toHaveLength(0)
  })

  it('exports an unlinked task once, then rejects a second attempt from the same preview', async () => {
    const { context, repo, writes } = fixture()
    await repo.createTask({ title: 'Local', description: 'Notes', tags: ['private'], priority: 1, status: 'planned', dueDate: '2026-01-02' })
    const [local] = (await review(context)).local
    await commit(context, { type: 'export', local })
    await expect(commit(context, { type: 'export', local })).rejects.toThrow('changed')
    expect(writes).toEqual([{
      method: 'POST', body: { title: 'Local', notes: 'Notes', status: 'needsAction', due: '2026-01-02T00:00:00.000Z' },
    }])
    expect((await review(context)).pairs[0].state).toBe('matched')
  })

  it('reserves a copy before dispatch and prevents another export when the first reply is lost', async () => {
    const { context, repo, writes } = fixture()
    await repo.createTask({ title: 'Local', description: '', priority: 1, status: 'active', tags: [] })
    const [local] = (await review(context)).local
    const request: Request = async (provider, path, options) => {
      await context.request(provider, path, options)
      throw new Error('Reply lost')
    }
    await expect(commit({ ...context, request }, { type: 'export', local })).rejects.toThrow('Reply lost')
    const preview = await review(context)
    expect(preview.local).toHaveLength(0)
    expect(preview.pairs[0]).toMatchObject({ state: 'paused', link: { localId: local.id, remoteId: '' } })
    await expect(commit(context, { type: 'export', local })).rejects.toThrow('changed')
    expect(writes).toHaveLength(1)
    await commit(context, { type: 'unlink', pair: preview.pairs[0] })
    expect((await review(context)).local).toHaveLength(1)
  })

  it('cancels a local import if the account changes while the provider is responding', async () => {
    const { context, repo } = fixture()
    const [remote] = (await review(context)).remote
    let active = true
    const request: Request = async (...args) => {
      const result = await context.request(...args)
      active = false
      return result
    }
    await expect(commit({ ...context, request, active: () => active }, { type: 'import', remote })).rejects.toThrow('changed')
    expect(await repo.listTasks()).toEqual([])
    expect((await review(context)).pairs).toHaveLength(0)
  })

  it('round-trips inclusive calendar dates and keeps countdown and color local', async () => {
    const storage = createMemoryStorage()
    const event = { id: 'event', summary: 'Trip', etag: '"1"', start: { date: '2026-04-01' }, end: { date: '2026-04-04' } }
    const request: Request = async (_, path, options) => {
      if (options) Object.assign(event, options.body)
      return path.includes('?') ? { items: [event] } : event
    }
    const source: Source = { service: 'calendar', id: 'calendar', name: 'Main', account: 'me' }
    const context = { storage, request, planner: calendarSync, source }
    const [remote] = (await review(context)).remote
    await commit(context, { type: 'import', remote })
    const repo = createCalendarRepository(storage)
    const [trip] = await repo.listEvents()
    expect(trip.endDate).toBe('2026-04-03')
    await repo.updateEvent(trip.id, { endDate: '2026-04-04', countdown: true, color: '#abcdef' })
    await commit(context, { type: 'push', pair: (await review(context)).pairs[0] })
    expect(event.end.date).toBe('2026-04-05')
    expect(event).not.toHaveProperty('color')
    event.summary = 'Holiday'
    await commit(context, { type: 'pull', pair: (await review(context)).pairs[0] })
    expect(await repo.getEvent(trip.id)).toMatchObject({ title: 'Holiday', countdown: true, color: '#abcdef' })
  })
})
