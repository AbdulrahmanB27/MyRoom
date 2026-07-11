import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createGoalsService } from './services/goals.service'

function service() {
  return createGoalsService(createMemoryStorage())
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
    expect(detail.doneCount).toBe(1)
    expect(detail.nextMilestone?.id).toBe(second.id)
  })

  it('moves milestones up and down, ignoring impossible moves', async () => {
    const goals = service()
    const goal = await goals.createGoal({ title: 'Ordered' })
    const a = await goals.addMilestone(goal.id, 'A')
    const b = await goals.addMilestone(goal.id, 'B')
    await goals.moveMilestone(b.id, 'up')
    let titles = (await goals.listMilestones(goal.id)).map((m) => m.title)
    expect(titles).toEqual(['B', 'A'])
    await goals.moveMilestone(b.id, 'up') // already first — no-op
    titles = (await goals.listMilestones(goal.id)).map((m) => m.title)
    expect(titles).toEqual(['B', 'A'])
    await goals.moveMilestone(b.id, 'down')
    titles = (await goals.listMilestones(goal.id)).map((m) => m.title)
    expect(titles).toEqual(['A', 'B'])
    void a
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
    expect(summaries[0].totalCount).toBe(1)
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
