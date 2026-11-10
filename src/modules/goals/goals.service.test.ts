import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createGoalsService, finishedSteps } from './services/goals.service'
import { asPercent, stepTree } from './services/steps'
import { GOALS_COLLECTION, MILESTONES_COLLECTION, type Goal, type Milestone } from './schema'

function service() {
  return createGoalsService(createMemoryStorage())
}

// Raw storage, as an older MyRoom or another device leaves it — and to see what a reorder wrote.
function withStorage() {
  const storage = createMemoryStorage()
  return {
    goals: createGoalsService(storage),
    raw: storage.store<Milestone>(MILESTONES_COLLECTION),
    rawGoals: storage.store<Goal>(GOALS_COLLECTION),
  }
}

describe('goal management', () => {
  it('creates active goals with sensible defaults', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: '  Run a marathon  ' })
    expect(goal.title).toBe('Run a marathon')
    expect(goal.status).toBe('active')
    expect(goal.widgetMode).toBe('next-milestone')
    expect(goal.priority).toBe(3)
  })

  it('rejects unnamed goals', async () => {
    await expect(service().createGoal({ title: ' ' })).rejects.toThrow('needs a title')
  })

  it('lifecycle: complete sets completedAt, archive hides, restore returns', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Ship MyRoom' })
    const done = await goals.setGoalStatus(goal.id, 'completed')
    expect(done.completedAt).toBeTruthy()
    expect(await goals.listGoals('completed')).toHaveLength(1)
    expect(await goals.listGoals('active')).toHaveLength(0)
    await goals.archiveGoal(goal.id)
    expect(await goals.listGoals('completed')).toHaveLength(0)
    expect(await goals.listGoals('archived')).toHaveLength(1)
    await goals.restoreGoal(goal.id)
    expect(await goals.listGoals('completed')).toHaveLength(1)
  })

  it('undoing a reactivate puts back the day the goal was reached', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Ship MyRoom' })
    const reached = (await goals.setGoalStatus(goal.id, 'completed', '2026-01-02T10:00:00.000Z')).completedAt
    expect(reached).toBe('2026-01-02T10:00:00.000Z')
    expect((await goals.setGoalStatus(goal.id, 'active')).completedAt).toBeUndefined()
    expect((await goals.setGoalStatus(goal.id, 'completed', reached)).completedAt).toBe(reached)
  })
})

describe('milestones and roadmap order', () => {
  it('appends milestones in order and derives the next one', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Learn violin' })
    await goals.addMilestone(goal.id, 'Buy a violin')
    const second = await goals.addMilestone(goal.id, 'First lesson')
    await goals.addMilestone(goal.id, 'Play a full piece')

    let detail = (await goals.getGoalDetail(goal.id))!
    expect(detail.milestones.map((m) => m.orderIndex)).toEqual([0, 1, 2])
    expect(detail.nextMilestone?.title).toBe('Buy a violin')

    await goals.toggleMilestone(detail.milestones[0].id)
    detail = (await goals.getGoalDetail(goal.id))!
    expect(detail.percent).toBe(33)
    expect(detail.nextMilestone?.id).toBe(second.id)
  })

  it('drags steps into order, writing only the places that change', async () => {
    const { goals, raw } = withStorage()
    const goal = await goals.createGoal({ title: 'Ordered' })
    const a = await goals.addMilestone(goal.id, 'A')
    const b = await goals.addMilestone(goal.id, 'B')
    const c = await goals.addMilestone(goal.id, 'C')
    const untouched = (await raw.getById(a.id))!.updatedAt
    await goals.reorderMilestones([a.id, c.id, b.id])
    expect((await goals.listMilestones(goal.id)).map((m) => [m.title, m.orderIndex])).toEqual([
      ['A', 0],
      ['C', 1],
      ['B', 2],
    ])
    expect((await raw.getById(a.id))!.updatedAt).toBe(untouched)
    await goals.reorderMilestones([c.id, a.id, b.id])
    expect((await goals.listMilestones(goal.id)).map((m) => m.title)).toEqual(['C', 'A', 'B'])
  })

  it('two quick drags of one roadmap land in the last', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Quick' })
    const a = await goals.addMilestone(goal.id, 'A')
    const b = await goals.addMilestone(goal.id, 'B')
    const c = await goals.addMilestone(goal.id, 'C')
    await Promise.all([goals.reorderMilestones([b.id, a.id, c.id]), goals.reorderMilestones([c.id, b.id, a.id])])
    expect((await goals.listMilestones(goal.id)).map((m) => [m.title, m.orderIndex])).toEqual([
      ['C', 0],
      ['B', 1],
      ['A', 2],
    ])
  })

  it('deleting a milestone closes the order gap', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Gaps' })
    await goals.addMilestone(goal.id, 'A')
    const b = await goals.addMilestone(goal.id, 'B')
    await goals.addMilestone(goal.id, 'C')
    await goals.deleteMilestone(b.id)
    const rest = await goals.listMilestones(goal.id)
    expect(rest.map((m) => [m.title, m.orderIndex])).toEqual([
      ['A', 0],
      ['C', 1],
    ])
  })

  it('deleting a goal removes its milestones too', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Doomed' })
    await goals.addMilestone(goal.id, 'A')
    await goals.archiveGoal(goal.id)
    await goals.deleteGoal(goal.id)
    expect(await goals.listMilestones(goal.id)).toHaveLength(0)
    expect(await goals.listGoals('archived')).toHaveLength(0)
  })
})

describe('sub-steps', () => {
  it('nests steps and weighs each step the same as its siblings, however broken down', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Run a marathon' })
    const train = await goals.addMilestone(goal.id, 'Train')
    await goals.addMilestone(goal.id, 'Race day')
    const base = await goals.addMilestone(goal.id, 'Base miles', '', train.id)
    await goals.addMilestone(goal.id, 'Long runs', '', train.id)
    const first = await goals.addMilestone(goal.id, 'First 10k', '', base.id)
    await goals.addMilestone(goal.id, 'First 15k', '', base.id)

    let detail = (await goals.getGoalDetail(goal.id))!
    expect(detail.steps.map((node) => node.step.title)).toEqual(['Train', 'Race day'])
    expect(detail.steps[0].children.map((node) => [node.step.title, node.step.orderIndex])).toEqual([
      ['Base miles', 0],
      ['Long runs', 1],
    ])
    expect(detail.stepCount).toBe(6)
    // The next thing to do is the first step with nothing left to break down.
    expect(detail.nextMilestone?.id).toBe(first.id)

    // One of four leaves, but: First 10k is half of Base miles, half of Train, half of the goal.
    await goals.toggleMilestone(first.id)
    detail = (await goals.getGoalDetail(goal.id))!
    expect(detail.percent).toBe(13) // 0.5 × 0.5 × 0.5 = 12.5%
    expect(detail.steps[0].done).toBe(false)
  })

  it('ticking a step with sub-steps ticks them all, and the last sub-step finishes its parent', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Move house' })
    const pack = await goals.addMilestone(goal.id, 'Pack')
    const books = await goals.addMilestone(goal.id, 'Books', '', pack.id)
    const kitchen = await goals.addMilestone(goal.id, 'Kitchen', '', pack.id)

    await goals.toggleMilestone(books.id)
    expect((await goals.listMilestones(goal.id)).find((m) => m.id === pack.id)?.completed).toBe(false)
    await goals.toggleMilestone(kitchen.id)
    // Stored too, so a flat reader (an older MyRoom, an agent) agrees.
    expect((await goals.listMilestones(goal.id)).find((m) => m.id === pack.id)?.completed).toBe(true)
    expect((await goals.getGoalDetail(goal.id))!.percent).toBe(100)

    // All done: the parent's checkbox reopens everything under it.
    await goals.toggleMilestone(pack.id)
    expect((await goals.listMilestones(goal.id)).every((m) => !m.completed)).toBe(true)
    await goals.toggleMilestone(pack.id)
    expect((await goals.listMilestones(goal.id)).every((m) => m.completed)).toBe(true)

    // A finished step that gains a sub-step has something left to do again.
    await goals.addMilestone(goal.id, 'Plants', '', pack.id)
    expect((await goals.listMilestones(goal.id)).find((m) => m.id === pack.id)?.completed).toBe(false)
    expect((await goals.getGoalDetail(goal.id))!.percent).toBe(67)
  })

  it('reorders among siblings only, and deleting a step takes its sub-steps with it', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Garden' })
    const dig = await goals.addMilestone(goal.id, 'Dig')
    const plant = await goals.addMilestone(goal.id, 'Plant')
    const a = await goals.addMilestone(goal.id, 'Beds', '', dig.id)
    const b = await goals.addMilestone(goal.id, 'Paths', '', dig.id)
    await goals.addMilestone(goal.id, 'Edging', '', b.id)

    await goals.reorderMilestones([b.id, a.id])
    let detail = (await goals.getGoalDetail(goal.id))!
    expect(detail.steps[0].children.map((node) => node.step.title)).toEqual(['Paths', 'Beds'])
    // A step never jumps a level: ids from another list are ignored.
    await goals.reorderMilestones([b.id, plant.id, a.id])
    detail = (await goals.getGoalDetail(goal.id))!
    expect(detail.steps.map((node) => node.step.title)).toEqual(['Dig', 'Plant'])
    expect(detail.steps[0].children.map((node) => node.step.title)).toEqual(['Paths', 'Beds'])

    await goals.deleteMilestone(b.id)
    detail = (await goals.getGoalDetail(goal.id))!
    expect(detail.stepCount).toBe(3) // Dig, Beds, Plant: Paths and its Edging are gone
    expect(detail.steps[0].children.map((node) => [node.step.id, node.step.orderIndex])).toEqual([[a.id, 0]])
  })

  it('a sub-step whose parent was deleted elsewhere still shows, at the top', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Orphans' })
    const parent = await goals.addMilestone(goal.id, 'Parent')
    await goals.addMilestone(goal.id, 'Child', '', parent.id)
    // As if another client had removed just the parent.
    const raw = (await goals.listMilestones(goal.id)).filter((m) => m.id !== parent.id)
    expect(stepTree(raw).map((node) => node.step.title)).toEqual(['Child'])
  })
})

describe('the roadmap as stored by others', () => {
  it('moves a step whose parent was deleted elsewhere, among the top-level steps it shows with', async () => {
    const { goals, raw } = withStorage()
    const goal = await goals.createGoal({ title: 'Orphans' })
    const race = await goals.addMilestone(goal.id, 'Race day')
    // An older client deleted only "Train": its sub-step stays, pointing at nothing.
    const orphan = await raw.create({ goalId: goal.id, parentId: 'gone', title: 'Base miles', description: '', orderIndex: 0, completed: false })
    // Same position: the older step first.
    let titles = (await goals.getGoalDetail(goal.id))!.steps.map((node) => node.step.title)
    expect(titles).toEqual(['Race day', 'Base miles'])
    await goals.reorderMilestones([orphan.id, race.id])
    titles = (await goals.getGoalDetail(goal.id))!.steps.map((node) => node.step.title)
    expect(titles).toEqual(['Base miles', 'Race day'])
    // A new top-level step goes after both, not beside one of them.
    await goals.addMilestone(goal.id, 'Recover')
    titles = (await goals.getGoalDetail(goal.id))!.steps.map((node) => node.step.title)
    expect(titles[2]).toBe('Recover')
  })

  it('reordering fixes steps that share a position', async () => {
    const { goals, raw } = withStorage()
    const goal = await goals.createGoal({ title: 'Ties' })
    const a = await raw.create({ goalId: goal.id, title: 'A', description: '', orderIndex: 1, completed: false })
    const b = await raw.create({ goalId: goal.id, title: 'B', description: '', orderIndex: 1, completed: false })
    expect((await goals.getGoalDetail(goal.id))!.steps.map((node) => node.step.id)).toEqual([a.id, b.id])
    await goals.reorderMilestones([b.id, a.id])
    const steps = (await goals.getGoalDetail(goal.id))!.steps.map((node) => [node.step.title, node.step.orderIndex])
    expect(steps).toEqual([
      ['B', 0],
      ['A', 1],
    ])
  })

  it('steps in a loop of parents still show, at the top level', async () => {
    const { goals, raw } = withStorage()
    const goal = await goals.createGoal({ title: 'Loop' })
    const a = await raw.create({ goalId: goal.id, title: 'A', description: '', orderIndex: 0, completed: false })
    const b = await raw.create({ goalId: goal.id, parentId: a.id, title: 'B', description: '', orderIndex: 0, completed: false })
    await raw.update(a.id, { parentId: b.id })
    const self = await raw.create({ goalId: goal.id, title: 'Self', description: '', orderIndex: 1, completed: false })
    await raw.update(self.id, { parentId: self.id })
    const detail = (await goals.getGoalDetail(goal.id))!
    expect(detail.stepCount).toBe(3)
    expect(detail.steps.map((node) => node.step.title).sort()).toEqual(['A', 'Self'].sort())
  })

  it("a rename keeps the step's description", async () => {
    const { goals } = withStorage()
    const goal = await goals.createGoal({ title: 'Words' })
    const step = await goals.addMilestone(goal.id, 'Draft', 'the first pass')
    await goals.updateMilestone(step.id, { title: 'First draft' })
    const [stored] = await goals.listMilestones(goal.id)
    expect(stored.title).toBe('First draft')
    expect(stored.description).toBe('the first pass')
  })

  it('two quick ticks on sibling sub-steps leave the parent agreeing with them', async () => {
    const { goals } = withStorage()
    const goal = await goals.createGoal({ title: 'Pack' })
    const pack = await goals.addMilestone(goal.id, 'Pack')
    const books = await goals.addMilestone(goal.id, 'Books', '', pack.id)
    const kitchen = await goals.addMilestone(goal.id, 'Kitchen', '', pack.id)
    await goals.toggleMilestone(books.id)
    // Untick one and tick the other at once.
    await Promise.all([goals.toggleMilestone(books.id), goals.toggleMilestone(kitchen.id)])
    const stored = (await goals.listMilestones(goal.id)).find((step) => step.id === pack.id)!
    expect(stored.completed).toBe(false)
    expect((await goals.getGoalDetail(goal.id))!.steps[0].done).toBe(false)
  })

  it('a percent is 100 only when all is done and never 0 once anything is', async () => {
    expect(asPercent(0.996, false)).toBe(99)
    expect(asPercent(0.004, false)).toBe(1)
    expect(asPercent(0, false)).toBe(0)
    expect(asPercent(1, true)).toBe(100)
  })
})

describe('summaries and widget', () => {
  it('summaries sort by priority and carry progress', async () => {
    const goals = service()
    const low = await goals.createGoal({ title: 'Someday goal' })
    await goals.updateGoal(low.id, { priority: 5 })
    const top = await goals.createGoal({ title: 'Main goal' })
    await goals.updateGoal(top.id, { priority: 1 })
    await goals.addMilestone(top.id, 'Step one')
    const summaries = await goals.goalSummaries('active')
    expect(summaries[0].goal.title).toBe('Main goal')
    expect(summaries[0].stepCount).toBe(1)
    expect(summaries[0].percent).toBe(0)
  })

  it('goals follow your order once dragged; new ones go last; completed ones keep their places', async () => {
    const { goals, rawGoals } = withStorage()
    const titles = async () => (await goals.goalSummaries('active')).map((summary) => summary.goal.title)
    const a = await goals.createGoal({ title: 'A' })
    const b = await goals.createGoal({ title: 'B' })
    const c = await goals.createGoal({ title: 'C' })
    await goals.reorderGoals([c.id, a.id, b.id])
    const d = await goals.createGoal({ title: 'D' })
    expect(await titles()).toEqual(['C', 'A', 'B', 'D'])
    expect((await goals.goalDetails('active')).map((detail) => detail.goal.title)).toEqual(['C', 'A', 'B', 'D'])

    await goals.setGoalStatus(a.id, 'completed')
    const untouched = (await rawGoals.getById(a.id))!.updatedAt
    await goals.reorderGoals([d.id, c.id, b.id])
    expect(await titles()).toEqual(['D', 'C', 'B'])
    expect((await rawGoals.getById(a.id))!.updatedAt).toBe(untouched)
    // Brought back, it returns where it was.
    await goals.setGoalStatus(a.id, 'active')
    expect(await titles()).toEqual(['D', 'A', 'C', 'B'])
  })

  it('the featured goal is the highest priority; among equals, the first in your order', async () => {
    const goals = service()
    const a = await goals.createGoal({ title: 'A' })
    const b = await goals.createGoal({ title: 'B' })
    expect((await goals.getWidgetOverview()).featured?.title).toBe('A')
    await goals.reorderGoals([b.id, a.id])
    expect((await goals.getWidgetOverview()).featured?.title).toBe('B')
    await goals.updateGoal(a.id, { priority: 1 })
    expect((await goals.getWidgetOverview()).featured?.title).toBe('A')
  })

  it('widget respects widgetMode: next milestone vs final goal vision', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Build the cabin', vision: 'A quiet place in the woods.' })
    await goals.addMilestone(goal.id, 'Buy land')

    let overview = await goals.getWidgetOverview()
    expect(overview.featured?.display).toBe('Next: Buy land')

    await goals.updateGoal(goal.id, { widgetMode: 'final-goal' })
    overview = await goals.getWidgetOverview()
    expect(overview.featured?.display).toBe('A quiet place in the woods.')
    expect(overview.activeCount).toBe(1)
  })

  it('widget is empty-safe with no goals', async () => {
    const overview = await service().getWidgetOverview()
    expect(overview.activeCount).toBe(0)
    expect(overview.featured).toBeUndefined()
  })
})

describe('the dashboard insight', () => {
  // A Wednesday; its week began Monday 2026-11-09.
  const today = '2026-11-11'
  /** A moment on a local day, as completedAt stores it. */
  const on = (day: string) => new Date(`${day}T10:00:00`).toISOString()

  it('counts the steps someone ticked, by their local day — never a parent its sub-steps finished', async () => {
    const { goals, raw } = withStorage()
    const goal = await goals.createGoal({ title: 'Cabin' })
    const leaf = await goals.addMilestone(goal.id, 'Buy land')
    const parent = await goals.addMilestone(goal.id, 'Build')
    const first = await goals.addMilestone(goal.id, 'Walls', '', parent.id)
    const second = await goals.addMilestone(goal.id, 'Roof', '', parent.id)
    await goals.addMilestone(goal.id, 'Move in')
    for (const step of [leaf, first, second]) await goals.toggleMilestone(step.id)
    await raw.update(leaf.id, { completedAt: on('2026-11-10') })
    await raw.update(first.id, { completedAt: on('2026-11-02') })
    await raw.update(second.id, { completedAt: on('2026-11-03') })
    expect((await raw.getById(parent.id))?.completed).toBe(true)
    expect(finishedSteps(await raw.list()).sort()).toEqual(['2026-11-02', '2026-11-03', '2026-11-10'])
  })

  it('reads active goals, this month, last month and the weeks — on every goal still kept', async () => {
    const { goals, raw } = withStorage()
    const active = await goals.createGoal({ title: 'Active' })
    const reached = await goals.createGoal({ title: 'Reached' })
    const shelved = await goals.createGoal({ title: 'Shelved' })
    const finish = async (goalId: string, title: string, day: string) => {
      const step = await goals.addMilestone(goalId, title)
      await goals.toggleMilestone(step.id)
      await raw.update(step.id, { completedAt: on(day) })
    }
    await finish(active.id, 'One', '2026-11-10')
    await finish(active.id, 'Two', '2026-11-02')
    await finish(active.id, 'Three', '2026-11-03')
    await goals.addMilestone(active.id, 'Four')
    await finish(reached.id, 'Done long ago', '2026-10-15')
    await goals.setGoalStatus(reached.id, 'completed')
    await finish(shelved.id, 'Before shelving', '2026-11-01')
    await goals.archiveGoal(shelved.id)
    // A step whose goal was deleted on another device counts for nothing.
    const orphan = { goalId: 'gone', title: 'Orphan', description: '', orderIndex: 0, completed: true }
    await raw.create({ ...orphan, completedAt: on('2026-11-05') })

    const insight = await goals.getInsight({ today })
    expect(insight.goals.map((summary) => [summary.goal.title, summary.percent])).toEqual([['Active', 75]])
    expect(insight.stepsThisMonth).toBe(4)
    expect(insight.stepsLastMonth).toBe(1)
    expect(insight.weekly).toHaveLength(8)
    expect(insight.weekly[0].start).toBe('2026-09-21')
    expect(insight.weekly.at(-1)).toEqual({ start: '2026-11-09', count: 1 })
    expect(insight.weekly.map((week) => week.count)).toEqual([0, 0, 0, 1, 0, 1, 2, 1])
  })

  it('is empty-safe with no goals', async () => {
    const insight = await service().getInsight({ today, weeks: 12 })
    expect(insight).toMatchObject({ goals: [], stepsThisMonth: 0, stepsLastMonth: 0 })
    expect(insight.weekly.map((week) => week.count)).toEqual(Array(12).fill(0))
  })
})
