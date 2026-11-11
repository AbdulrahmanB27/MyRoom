import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createLinkService, removeLinksFor } from './linkService'

const idea = { module: 'ideas', type: 'idea', id: 'idea-1' }
const task = { module: 'tasks', type: 'task', id: 'task-1' }
const goal = { module: 'goals', type: 'goal', id: 'goal-1' }

describe('link service', () => {
  it('creates a link visible from both ends', async () => {
    const links = createLinkService(createMemoryStorage())
    await links.create(idea, task)
    const fromIdea = await links.listFor(idea)
    const fromTask = await links.listFor(task)
    expect(fromIdea).toHaveLength(1)
    expect(fromTask).toHaveLength(1)
    expect(fromIdea[0].id).toBe(fromTask[0].id)
    expect(fromIdea[0].fromModule).toBe('ideas')
    expect(fromIdea[0].toType).toBe('task')
  })

  it('scopes listFor to the exact entity', async () => {
    const links = createLinkService(createMemoryStorage())
    await links.create(idea, task)
    await links.create(goal, task)
    expect(await links.listFor(idea)).toHaveLength(1)
    expect(await links.listFor(task)).toHaveLength(2)
    expect(await links.listFor({ module: 'ideas', type: 'idea', id: 'other' })).toHaveLength(0)
  })

  it('removes links', async () => {
    const links = createLinkService(createMemoryStorage())
    const link = await links.create(idea, goal)
    await links.remove(link.id)
    expect(await links.listFor(idea)).toHaveLength(0)
    expect(await links.listFor(goal)).toHaveLength(0)
  })

  it('removes every link to deleted items, from either end, and nothing else', async () => {
    const storage = createMemoryStorage()
    const links = createLinkService(storage)
    const otherTask = { module: 'tasks', type: 'task', id: 'task-2' }
    const sameIdElsewhere = { module: 'ideas', type: 'idea', id: 'task-2' }
    await links.create(idea, task)
    await links.create(task, goal)
    await links.create(idea, otherTask)
    await links.create(goal, sameIdElsewhere)
    await removeLinksFor(storage, 'tasks', ['task-1', 'task-2'])
    expect(await links.listFor(task)).toHaveLength(0)
    expect(await links.listFor(otherTask)).toHaveLength(0)
    expect(await links.listFor(idea)).toHaveLength(0)
    expect(await links.listFor(sameIdElsewhere)).toHaveLength(1)
    await removeLinksFor(storage, 'goals', [])
    expect(await links.listFor(goal)).toHaveLength(1)
  })
})
