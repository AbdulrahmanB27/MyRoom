import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { QuoteList } from '../components/QuoteList'
import { useQuotesService } from '../hooks/useQuotes'

export function QuotesFavoritesView() {
  const service = useQuotesService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const quotes = useAsyncValue(
    () => service.listQuotes({ view: 'favorites', sort: 'updated' }),
    [service, version],
  )
  return (
    <QuoteList
      quotes={quotes}
      onChanged={refresh}
      emptyTitle="No favorites yet"
      emptyDescription="Tap the heart on the quotes that hit hardest — they stay close here."
    />
  )
}
