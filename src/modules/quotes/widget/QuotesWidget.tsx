import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { createQuotesService } from '../services/quotes.service'

export function QuotesWidget() {
  const storage = useStorage()
  const count = useAsyncValue(() => createQuotesService(storage).countAll(), [storage])
  return (
    <span className="block">
      <span className="text-2xl font-semibold tabular-nums">{count ?? '–'}</span>
      <span className="mt-0.5 block text-xs text-ink-soft">quotes collected</span>
    </span>
  )
}
