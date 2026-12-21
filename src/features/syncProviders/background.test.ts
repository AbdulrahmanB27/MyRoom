import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { tasksSync } from '@/modules/tasks/services/sync'
import { createTasksRepository } from '@/modules/tasks/storage/tasks.repository'
import { runBackground, runExclusive, reportsFor, interval } from './background'
import { accountKey, permissionsFor } from './permissions'
import type { Request, Source } from './provider'
import { collection, commit, review, type Link } from './sync'

function localDevice() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
    dump: () => JSON.stringify([...values]),
  }
}

async function setup() {
  const storage = createMemoryStorage()
  const repo = createTasksRepository(storage)
  const device = localDevice()
  const permissions = permissionsFor(() => device)
  const source: Source = { service: 'googleTasks', id: 'my-list', name: 'Private list', account: 'test-account' }
  const online = { id: 'item', title: 'Plan', status: 'needsAction', notes: 'Private contents', etag: '"1"' }
  const writes: unknown[] = []
  const request = vi.fn<Request>(async (_, path, options) => {
    if (path.includes('users/@me')) return { items: [{ id: source.id, title: source.name }] }
    if (!path.includes('/lists/my-list/tasks')) throw new Error('Wrong list.')
    if (options) {
      writes.push(options.body)
      Object.assign(online, options.body, { etag: '"2"' })
    }
    return path.includes('?') ? { items: [online] } : { ...online }
  })
  const context = { storage, source, request, permissions, planner: tasksSync }
  const [remote] = (await review(context)).remote
  await commit(context, { type: 'import', remote })
  const { pairs: [pair] } = await review(context)
  const deps = {
    storage, device, request, accounts: { google: source.account }, active: () => true,
    authorized: vi.fn(async () => true),
    planner: (id: string) => id === 'tasks' ? tasksSync : undefined,
  }
  const owner = await accountKey(source.service, source.account)
  const statuses = () => reportsFor(device, owner)
  request.mockClear()
  return { context, deps, source, pair, repo, device, storage, request, writes, online, statuses, owner }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('automatic planner sync', () => {
  it('syncs only one-sided changes, targets the linked ID and keeps credentials and plain text out of device metadata', async () => {
    vi.useFakeTimers()
    const { deps, pair, repo, device, request, writes, online, statuses } = await setup()
    await repo.updateTask(pair.link.localId, { title: 'Edited in MyRoom' })
    expect(await runBackground(deps)).toBe(true)
    expect(writes).toEqual([{ title: 'Edited in MyRoom' }])
    expect(request.mock.calls.some(([, path]) => path.endsWith('/tasks/item'))).toBe(true)
    expect(request.mock.calls.some(([, path]) => path.includes('/tasks?'))).toBe(false)
    const count = request.mock.calls.length
    await runBackground(deps)
    expect(request).toHaveBeenCalledTimes(count)
    vi.advanceTimersByTime(interval)
    online.title = 'Edited online'
    await runBackground(deps)
    expect((await repo.getTask(pair.link.localId))?.title).toBe('Edited online')
    expect(writes).toHaveLength(1)
    expect(statuses()[0]).toMatchObject({ conflicts: 0, approvals: 0, paused: 0 })
    for (const secret of ['test-account', 'my-list', 'Private contents', 'Edited online']) {
      expect(device.dump()).not.toContain(secret)
    }
  })

  it('pauses a local edit to a completed Todoist task without blocking later changes or masking conflicts', async () => {
    const storage = createMemoryStorage()
    const repo = createTasksRepository(storage)
    const device = localDevice()
    const source: Source = { service: 'todoist', account: 'owner', id: 'project', name: 'Project' }
    const done = { id: 'done', project_id: source.id, content: 'Finished' }
    const open = { id: 'open', project_id: source.id, content: 'Pending', checked: false }
    const request = vi.fn<Request>(async (_, path, options) => {
      if (options) throw new Error('Unexpected Todoist write')
      if (path === '/api/v1/projects') return { results: [source] }
      if (path.startsWith('/api/v1/tasks/completed/')) return { items: [done] }
      if (path.startsWith('/api/v1/tasks?')) return { results: [open] }
      if (path === '/api/v1/tasks/open') return open
      throw new Error('Unexpected Todoist request')
    })
    const context = { storage, source, request, planner: tasksSync, permissions: permissionsFor(() => device) }
    const [pending, finished] = (await review(context)).remote
    await commit(context, { type: 'import', remote: pending })
    await commit(context, { type: 'import', remote: finished })
    const [first, second] = (await review(context)).pairs
    expect(first.link.remoteId).toBe(done.id)
    const state = async () => (await review(context)).pairs.find(pair => pair.link.remoteId === done.id)?.state
    await repo.updateTask(first.link.localId, { description: 'Local edit' })
    open.content = 'Updated online'
    expect(await runBackground({
      storage, device, request, accounts: { todoist: source.account }, active: () => true,
      authorized: async () => true, planner: () => tasksSync,
    })).toBe(true)
    expect(reportsFor(device, await accountKey(source.service, source.account))[0]).toMatchObject({ paused: 1, changed: 1 })
    expect((await repo.getTask(first.link.localId))?.description).toBe('Local edit')
    expect((await repo.getTask(second.link.localId))?.title).toBe('Updated online')
    expect(request.mock.calls.some(([, , options]) => options)).toBe(false)
    expect(await state()).toBe('paused')
    await repo.updateTask(first.link.localId, { status: 'active' })
    expect(await state()).toBe('push')
    await repo.updateTask(first.link.localId, { status: 'completed' })
    done.content = 'Edited online too'
    expect(await state()).toBe('conflict')
  })

  it('leaves conflicts for a manual decision and never recreates an archived item', async () => {
    vi.useFakeTimers()
    const { deps, pair, repo, writes, online, statuses } = await setup()
    await repo.updateTask(pair.link.localId, { title: 'My copy' })
    online.title = 'Their copy'
    await runBackground(deps)
    expect(statuses()[0].conflicts).toBe(1)
    expect((await repo.getTask(pair.link.localId))?.title).toBe('My copy')
    expect(writes).toHaveLength(0)
    vi.advanceTimersByTime(interval)
    await repo.archiveTask(pair.link.localId)
    await runBackground(deps)
    expect(statuses()[0].paused).toBe(1)
    expect(await repo.listTasks()).toHaveLength(0)
    expect(writes).toHaveLength(0)
  })

  it('requires approval for imported matching copies, then honors a manual approval for that exact pair only', async () => {
    const { deps, storage, request, pair, owner, context, writes } = await setup()
    const restored = createMemoryStorage()
    await restored.importData(await storage.exportData())
    const fresh = localDevice()
    const permissions = permissionsFor(() => fresh)
    const imported = { ...context, storage: restored, permissions }
    const automatic = { ...deps, storage: restored, device: fresh }
    await runBackground(automatic)
    expect(reportsFor(fresh, owner)[0].approvals).toBe(1)
    expect(request).toHaveBeenCalledTimes(1)
    const [unapproved] = (await review(imported)).pairs
    expect(unapproved.state).toBe('approval')
    await expect(commit({ ...imported, automatic: async () => true }, { type: 'align', pair: unapproved })).rejects.toThrow('changed')
    await commit(imported, { type: 'align', pair: unapproved })
    expect((await review(imported)).pairs[0].state).toBe('matched')
    const altered = await restored.store<Link>(collection).update(pair.link.id, { remoteId: 'different' })
    expect(await permissions.approved(altered)).toBe(false)
    expect(writes).toHaveLength(0)
  })

  it('rejects a quarantined baseline even on a previously approved desktop', async () => {
    const { deps, pair, repo, request, storage, context, statuses } = await setup()
    await storage.store<Link>(collection).update(pair.link.id, { baseline: '' })
    await repo.updateTask(pair.link.localId, { title: 'Imported replacement' })
    await runBackground(deps)
    expect(statuses()[0].approvals).toBe(1)
    expect(request.mock.calls.some(([, path]) => path.includes('/tasks/item'))).toBe(false)
    expect((await review(context)).pairs[0].state).toBe('conflict')
  })

  it('does not let an unapproved imported link direct background reads in an approved list', async () => {
    const { storage, pair, deps, request, statuses } = await setup()
    await storage.store<Link>(collection).create({
      scope: pair.link.scope, baseline: pair.link.baseline, localId: 'unknown', remoteId: 'unapproved',
    })
    expect(await runBackground(deps)).toBe(true)
    expect(statuses()[0].approvals).toBe(1)
    expect(request.mock.calls.some(([, path]) => path.includes('unapproved'))).toBe(false)
  })

  it('stops on account changes, follower mode, or an online switch turned off mid-pass', async () => {
    const { deps, request, writes, pair, repo } = await setup()
    await repo.updateTask(pair.link.localId, { title: 'Local update' })
    await runBackground({ ...deps, accounts: { google: 'other' } })
    await runBackground({ ...deps, authorized: async () => false })
    expect(request).not.toHaveBeenCalled()
    deps.authorized.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    await runBackground(deps)
    expect(writes).toHaveLength(0)
    expect((await repo.getTask(pair.link.localId))?.title).toBe('Local update')
  })

  it('never restores a quarantined baseline after a slow remote response', async () => {
    const { deps, pair, repo, request, storage, statuses, context } = await setup()
    await repo.updateTask(pair.link.localId, { title: 'Local update' })
    const changing: Request = async (...args) => {
      const result = await request(...args)
      if (args[2]) await storage.store<Link>(collection).update(pair.link.id, { baseline: '' })
      return result
    }
    expect(await runBackground({ ...deps, request: changing })).toBe(false)
    expect(statuses()[0].error).toBeTruthy()
    expect((await review(context)).pairs[0].state).toBe('approval')
  })

  it('reports a scoped failure without saving raw API errors or sending other writes', async () => {
    const { deps, writes, statuses, pair, request } = await setup()
    const fail: Request = async (...args) => {
      if (args[1].endsWith('/tasks/item')) throw Object.assign(new Error('sensitive error'), { status: 403 })
      return request(...args)
    }
    expect(await runBackground({ ...deps, request: fail })).toBe(false)
    expect(statuses()[0]).toMatchObject({ scope: pair.link.scope, error: 'Check permissions for this account and list.' })
    expect(writes).toHaveLength(0)
  })

  it('skips the pass when another desktop window owns the worker lock', async () => {
    const { deps, request } = await setup()
    const lock = vi.fn(async (_name, _opts, run) => run(null))
    vi.stubGlobal('navigator', { locks: { request: lock } })
    expect(await runExclusive(deps)).toBe(true)
    expect(lock).toHaveBeenCalledWith('myroom:auto-sync:v1', { ifAvailable: true }, expect.any(Function))
    expect(request).not.toHaveBeenCalled()
  })
})
