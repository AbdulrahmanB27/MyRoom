import { Heart, Quote as QuoteIcon, Shuffle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button, EmptyState, Panel } from '@/design/components'
import { cn } from '@/design/cn'
import { useQuotesService } from '../hooks/useQuotes'
import type { Quote } from '../schema'

/** The signature view: one quote, given room to land. */
export function QuotesRandomView() {
  const service = useQuotesService()
  const [quote, setQuote] = useState<Quote | null | undefined>(undefined)

  const draw = useCallback(
    async (excludeId?: string) => {
      const next = await service.randomQuote(excludeId)
      setQuote(next ?? null)
    },
    [service],
  )

  useEffect(() => {
    void draw()
  }, [draw])

  if (quote === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (quote === null) {
    return (
      <EmptyState
        icon={QuoteIcon}
        accent="var(--color-quotes)"
        title="Nothing to surface yet"
        description="Save a few quotes and let this view hand one back when you need it."
      />
    )
  }
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Panel className="space-y-5 px-8 py-12 text-center">
        <span aria-hidden className="font-display block text-5xl leading-none" style={{ color: 'var(--color-quotes)' }}>
          “
        </span>
        <blockquote>
          <p className="font-display text-2xl leading-snug text-balance">{quote.text}</p>
          <footer className="mt-4 text-sm text-ink-soft">
            — {quote.author || 'Unknown'}
            {quote.source && <span className="text-ink-soft/70"> · {quote.source}</span>}
          </footer>
        </blockquote>
      </Panel>
      <div className="flex items-center justify-center gap-2">
        <Button variant="primary" onClick={() => draw(quote.id)}>
          <Shuffle className="size-4" /> Another
        </Button>
        <Button
          variant="ghost"
          onClick={async () => {
            const updated = await service.toggleFavorite(quote.id)
            setQuote(updated)
          }}
        >
          <Heart
            className={cn('size-4', quote.favorite && 'text-[color:var(--color-quotes)]')}
            fill={quote.favorite ? 'currentColor' : 'none'}
          />
          {quote.favorite ? 'Favorited' : 'Favorite'}
        </Button>
      </div>
    </div>
  )
}
