import { Quote as QuoteIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState, LoadingState } from '@/design/components'
import { QuoteCard } from './QuoteCard'
import type { Quote } from '../schema'

export function QuoteList({
  quotes,
  onChanged,
  emptyTitle,
  emptyDescription,
  emptyAction,
  cardActions,
  onFavoriteToggled,
}: {
  quotes: Quote[] | undefined
  onChanged: () => void
  emptyTitle: string
  emptyDescription: string
  /** A way out of the empty state (clearing a search that found nothing). */
  emptyAction?: ReactNode
  cardActions?: (quote: Quote) => ReactNode
  onFavoriteToggled?: (quote: Quote) => void
}) {
  if (quotes === undefined) return <LoadingState />
  if (quotes.length === 0) {
    return (
      <EmptyState
        icon={QuoteIcon}
        accent="var(--color-quotes)"
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    )
  }
  return (
    <div className="space-y-3">
      {quotes.map((quote) => (
        <QuoteCard
          key={quote.id}
          quote={quote}
          onChanged={onChanged}
          actions={cardActions?.(quote)}
          onFavoriteToggled={onFavoriteToggled}
        />
      ))}
    </div>
  )
}
