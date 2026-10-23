import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { showToast } from '@/design/toasts'
import { QuoteList } from '../components/QuoteList'
import { quotesChanged, useQuotesRevision, useQuotesService } from '../hooks/useQuotes'
import { toastText } from '../utils/toastText'

export function QuotesFavoritesView() {
  const service = useQuotesService()
  const { revision, refresh } = useQuotesRevision()
  const quotes = useAsyncValue(
    () => service.listQuotes({ view: 'favorites', sort: 'updated' }),
    [service, revision],
    { keepPrevious: true },
  )
  return (
    <QuoteList
      quotes={quotes}
      onChanged={refresh}
      emptyTitle="No favorites yet"
      emptyDescription="Tap the heart on the quotes that hit hardest — they stay close here."
      onFavoriteToggled={(quote) => {
        // Un-hearting takes it off this list: say so, with a way back.
        if (quote.favorite) return
        showToast({
          message: `Unfavorited ${toastText(quote.text)}`,
          action: {
            label: 'Undo',
            run: async () => {
              await service.setFavorite(quote.id, true)
              quotesChanged()
            },
          },
        })
      }}
    />
  )
}
