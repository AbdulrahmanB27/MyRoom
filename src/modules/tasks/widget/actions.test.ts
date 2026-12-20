import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { WidgetActionsProvider } from '@/core/hooks/widgetActions'
import { todayKey } from '@/core/utils/dates'
import { createTasksService } from '../services/tasks.service'
import { completeWidgetTask } from './actions'
import { TasksWidget } from './TasksWidget'

vi.mock('@/core/runtime/RuntimeProvider', () => ({ useStorage: () => createMemoryStorage() }))
vi.mock('@/core/hooks/useWidgetValue', () => ({ useWidgetValue: vi.fn() }))

describe('tasks on the focused room widget', () => {
  it('only renders a named button on an opted-in surface', async () => {
    const tasks = createTasksService(createMemoryStorage())
    await tasks.captureTask({ title: 'Bring keys' })
    vi.mocked(useWidgetValue).mockReturnValue(await tasks.getWidgetOverview())
    const widget = createElement(TasksWidget)
    expect(renderToStaticMarkup(widget)).not.toContain('<button')
    const focused = renderToStaticMarkup(createElement(WidgetActionsProvider, { value: true }, widget))
    expect(focused).toContain('<button type="button" aria-label="Complete Bring keys"')
  })

  it('checks off a due Later task and Undo restores both status and due date', async () => {
    const tasks = createTasksService(createMemoryStorage())
    const task = await tasks.captureTask({ title: 'Bring keys', when: 'later', dueDate: todayKey() })
    const [shown] = (await tasks.getWidgetOverview()).next
    const undo = await completeWidgetTask(tasks, shown)
    expect((await tasks.getWidgetOverview()).doneToday).toBe(1)
    expect(await completeWidgetTask(tasks, shown)).toBeUndefined()
    expect((await tasks.getTask(task.id))?.status).toBe('completed')
    await undo?.()
    expect(await tasks.getTask(task.id)).toMatchObject({ status: 'planned', dueDate: task.dueDate })
  })

  it('leaves a task alone if it moved out of Today before the click or Undo', async () => {
    const tasks = createTasksService(createMemoryStorage())
    const task = await tasks.captureTask({ title: 'Send letter' })
    const [shown] = (await tasks.getWidgetOverview()).next
    const undo = await completeWidgetTask(tasks, shown)
    await tasks.moveToLater(task.id)
    await undo?.()
    expect(await completeWidgetTask(tasks, shown)).toBeUndefined()
    expect((await tasks.getTask(task.id))?.status).toBe('planned')
  })
})
