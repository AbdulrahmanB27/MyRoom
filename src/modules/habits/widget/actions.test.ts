import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { WidgetActionsProvider } from '@/core/hooks/widgetActions'
import { addDays, todayKey } from '@/core/utils/dates'
import { createHabitsService } from '../services/habits.service'
import { toggleWidgetHabit } from './actions'
import { HabitsWidget } from './HabitsWidget'

vi.mock('@/core/runtime/RuntimeProvider', () => ({ useStorage: () => createMemoryStorage() }))
vi.mock('@/core/hooks/useWidgetValue', () => ({ useWidgetValue: vi.fn() }))

describe('habits on the focused room widget', () => {
  it('only renders a named toggle on an opted-in surface', async () => {
    const habits = createHabitsService(createMemoryStorage())
    const habit = await habits.createHabit({ name: 'Read' })
    await habits.toggleHabit(habit.id, todayKey())
    vi.mocked(useWidgetValue).mockReturnValue(await habits.getWidgetOverview())
    const widget = createElement(HabitsWidget)
    expect(renderToStaticMarkup(widget)).not.toContain('<button')
    const focused = renderToStaticMarkup(createElement(WidgetActionsProvider, { value: true }, widget))
    expect(focused).toContain('<button type="button" aria-label="Read" aria-pressed="true"')
  })

  it('toggles both ways but a stale pill cannot reverse an existing check-in', async () => {
    const habits = createHabitsService(createMemoryStorage())
    await habits.createHabit({ name: 'Read' })
    const [open] = (await habits.getWidgetOverview()).habits
    expect(await toggleWidgetHabit(habits, todayKey(), open)).toBe(true)
    expect(await toggleWidgetHabit(habits, todayKey(), open)).toBeUndefined()
    const [done] = (await habits.getWidgetOverview()).habits
    expect(done.done).toBe(true)
    expect(await toggleWidgetHabit(habits, todayKey(), done)).toBe(false)
    expect((await habits.getWidgetOverview()).doneCount).toBe(0)
  })

  it('ignores a different day and a paused habit', async () => {
    const habits = createHabitsService(createMemoryStorage())
    const habit = await habits.createHabit({ name: 'Walk' })
    const [shown] = (await habits.getWidgetOverview()).habits
    expect(await toggleWidgetHabit(habits, addDays(todayKey(), -1), shown)).toBeUndefined()
    await habits.updateHabit(habit.id, { active: false })
    expect(await toggleWidgetHabit(habits, todayKey(), shown)).toBeUndefined()
    expect(await habits.countCheckIns(habit.id)).toBe(0)
  })
})
