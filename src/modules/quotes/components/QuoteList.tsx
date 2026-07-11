import { Quote as QuoteIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState } from '@/design/components'
import { QuoteCard } from './QuoteCard'
import type { Quote } from '../schema'

export function QuoteList({ quotes, onChanged, emptyTitle, emptyDescription, cardActions }: {
  quotes: Quote[] | undefined
  onChanged: () => void
  emptyTitle: string
  emptyDescription: string
  cardActions?: (quote: Quote) => ReactNode
}) {
  if (quotes === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (quotes.length === 0) {
    return (
      <EmptyState
        icon={QuoteIcon}
        accent="var(--color-quotes)"
        title={emptyTitle}
        description={emptyDescription}
      />
    )
  }
  return (
    <div className="space-y-3">
      {quotes.map((quote) => (
        <QuoteCard key={quote.id} quote={quote} onChanged={onChanged} actions={cardActions?.(quote)} />
      ))}
    </div>
  )
}
