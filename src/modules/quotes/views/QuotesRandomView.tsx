import { Heart, Pin, Quote as QuoteIcon, Shuffle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button, EmptyState, LoadingState, Panel } from '@/design/components'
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

  if (quote === undefined) return <LoadingState />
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
  // Long quotes step down in size so they still land as one piece.
  const fit =
    quote.text.length > 420
      ? 'text-base'
      : quote.text.length > 260
        ? 'text-lg'
        : quote.text.length > 140
          ? 'text-xl'
          : 'text-2xl'
  return (
    <div className="space-y-4">
      {/* The panel keeps the page's column; the words keep a reading measure inside it. */}
      <Panel className="px-6 py-12 text-center sm:px-8">
        <blockquote className="mx-auto max-w-2xl">
          <p
            className={cn(
              'font-display leading-snug font-semibold tracking-tight text-balance [overflow-wrap:anywhere]',
              fit,
            )}
          >
            {/* The mark is part of the first line (a plain inline: no line can break after an
                opening quote), hung into the margin by its own width so the words stay centred. */}
            <span aria-hidden className="-ml-[0.42em]" style={{ color: 'var(--color-quotes)' }}>
              “
            </span>
            {quote.text}
          </p>
          <footer className="mt-4 text-sm text-ink-soft">
            — {quote.author || 'Unknown'}
            {quote.source && <span className="text-ink-faint"> · {quote.source}</span>}
          </footer>
        </blockquote>
      </Panel>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button variant="primary" onClick={() => draw(quote.id)} data-tip="Draw another quote at random">
          <Shuffle className="size-4" /> Another
        </Button>
        <Button
          variant="ghost"
          aria-pressed={quote.favorite}
          onClick={async () => {
            const updated = await service.toggleFavorite(quote.id)
            setQuote(updated)
          }}
        >
          <Heart
            className="size-4"
            fill={quote.favorite ? 'currentColor' : 'none'}
            style={quote.favorite ? { color: 'var(--color-quotes)' } : undefined}
          />
          {quote.favorite ? 'Favorited' : 'Favorite'}
        </Button>
        <Button
          variant="ghost"
          aria-pressed={quote.pinned}
          data-tip="A pinned quote holds the board until you unpin it"
          data-tip-align="end"
          onClick={async () => {
            const updated = await service.togglePinned(quote.id)
            setQuote(updated)
          }}
        >
          <Pin
            className="size-4"
            fill={quote.pinned ? 'currentColor' : 'none'}
            style={quote.pinned ? { color: 'var(--color-quotes)' } : undefined}
          />
          {quote.pinned ? 'Pinned' : 'Pin'}
        </Button>
      </div>
    </div>
  )
}
