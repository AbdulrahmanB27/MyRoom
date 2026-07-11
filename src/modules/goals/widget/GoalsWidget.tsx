import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createGoalsService } from '../services/goals.service'

export function GoalsWidget() {
  const storage = useStorage()
  const count = useAsyncValue(() => createGoalsService(storage).countActive(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{count ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">active goals</span>
    </span>
  )
}
