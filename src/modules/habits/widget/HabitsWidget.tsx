import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createHabitsService } from '../services/habits.service'

export function HabitsWidget() {
  const storage = useStorage()
  const count = useAsyncValue(() => createHabitsService(storage).countActive(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{count ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">active habits</span>
    </span>
  )
}
