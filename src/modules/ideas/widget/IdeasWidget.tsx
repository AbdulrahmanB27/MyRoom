import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createIdeasService } from '../services/ideas.service'

export function IdeasWidget() {
  const storage = useStorage()
  const count = useAsyncValue(() => createIdeasService(storage).countActive(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{count ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">ideas captured</span>
    </span>
  )
}
