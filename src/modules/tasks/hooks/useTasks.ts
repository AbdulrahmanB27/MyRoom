import { useCallback, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createTasksService, type TaskListOptions } from '../services/tasks.service'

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

/** Tasks for a view plus a refresh() to call after mutations. Re-reads after every quick add. */
export function useTasksList(options: TaskListOptions) {
  const service = useTasksService()
  const capturedAt = useCapturedAt()
  const [version, setVersion] = useState(0)
  const tasks = useAsyncValue(
    () => service.listTasks(options),
    [
      service, version, capturedAt,
      options.view, options.search, options.when, options.priority, options.projectId, options.tag, options.sort,
    ],
  )
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { tasks, refresh, service }
}
