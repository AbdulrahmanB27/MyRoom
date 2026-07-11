import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createTasksService } from '../services/tasks.service'

export function TasksWidget() {
  const storage = useStorage()
  const count = useAsyncValue(() => createTasksService(storage).countOpen(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{count ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">open tasks</span>
    </span>
  )
}
