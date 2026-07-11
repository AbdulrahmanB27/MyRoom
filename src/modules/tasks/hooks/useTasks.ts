import { useCallback, useMemo, useState } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createTasksService, type TaskListOptions } from '../services/tasks.service'

export function useTasksService() {
  const storage = useStorage()
  return useMemo(() => createTasksService(storage), [storage])
}

/** Tasks for a view plus a refresh() to call after mutations. */
export function useTasksList(options: TaskListOptions) {
  const service = useTasksService()
  const [version, setVersion] = useState(0)
  const tasks = useAsyncValue(
    () => service.listTasks(options),
    [service, version, options.view, options.search, options.status, options.priority, options.projectId, options.tag, options.sort],
  )
  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  return { tasks, refresh, service }
}
