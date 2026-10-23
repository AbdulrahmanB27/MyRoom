import { useCallback, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { create } from 'zustand'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createSettingsService } from '@/core/settings/settingsService'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { createTasksService, type TaskListOptions, type TaskWhen } from '../services/tasks.service'
import { tasksSettingsDefaults, type ListOrder, type TasksSettings } from '../settings'

export function useTasksService() {
  const storage = useStorage()
  return useMemo(() => createTasksService(storage), [storage])
}

/** What TasksLayout hands its views: bumped whenever its quick add saves a task. */
export interface TasksOutletContext {
  capturedAt: number
}

/** 0 outside the layout (the detail view), so lists there just never see a capture. */
export function useCapturedAt(): number {
  const context = useOutletContext<Partial<TasksOutletContext> | undefined>()
  return typeof context?.capturedAt === 'number' ? context.capturedAt : 0
}

/**
 * Bumped by a change made from outside any one list — an Undo in a toast,
 * which can land after the list it came from has gone (another tab) — so
 * whichever lists are on screen re-read.
 */
const useTasksTouched = create<{ revision: number }>()(() => ({ revision: 0 }))

export function touchTasks(): void {
  useTasksTouched.setState((state) => ({ revision: state.revision + 1 }))
}

/** Changes with every touchTasks(): a dependency for reads outside useTasksList. */
export function useTasksRevision(): number {
  return useTasksTouched((state) => state.revision)
}

/** Tasks for a view plus a refresh() to call after mutations. Re-reads after every quick add and every touchTasks(). */
export function useTasksList(options: TaskListOptions) {
  const service = useTasksService()
  const capturedAt = useCapturedAt()
  const touched = useTasksRevision()
  const [version, setVersion] = useState(0)
  const tasks = useAsyncValue(
    () => service.listTasks(options),
    [
      service, version, capturedAt, touched,
      options.view, options.search, options.when, options.priority, options.projectId, options.tag, options.sort,
    ],
    // Re-read in place: a tick, a move or a drop must not blink the list out to Loading.
    { keepPrevious: true },
  )
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { tasks, refresh, service }
}

const orderKey = { today: 'todayOrder', later: 'laterOrder' } as const satisfies Record<TaskWhen, keyof TasksSettings>

/**
 * Today's or Later's order — the list's own, or "My order" — and the switch
 * to change it. Remembered in the module's settings, so the window and the
 * wallpaper open a list the same way. undefined while the setting loads.
 */
export function useListOrder(list: TaskWhen): [ListOrder | undefined, (order: ListOrder) => void] {
  const storage = useStorage()
  const settings = useModuleSettings<TasksSettings>('tasks', tasksSettingsDefaults)
  // Shown at once; the stored setting follows.
  const [chosen, setChosen] = useState<ListOrder>()
  const stored = settings && (settings[orderKey[list]] === 'manual' ? 'manual' : 'natural')
  const choose = useCallback(
    (order: ListOrder) => {
      setChosen(order)
      void createSettingsService(storage).updateModuleSettings('tasks', { [orderKey[list]]: order })
    },
    [storage, list],
  )
  return [chosen ?? stored, choose]
}
