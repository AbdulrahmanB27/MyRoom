import { Heart, Pin } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { Card, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { useQuotesService } from '../hooks/useQuotes'
import type { Quote } from '../schema'

export function QuoteCard({ quote, onChanged, actions }: {
  quote: Quote
  onChanged: () => void
  actions?: ReactNode
}) {
  const navigate = useNavigate()
  const base = useModuleBasePath('quotes')
  const service = useQuotesService()

  return (
    <Card
      interactive
      role="button"
      tabIndex={0}
      onClick={() => navigate(`${base}/quote/${quote.id}`)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) navigate(`${base}/quote/${quote.id}`)
      }}
      className="cursor-pointer p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <blockquote className="min-w-0">
          <p className="font-display text-base leading-snug">
            <span aria-hidden style={{ color: 'var(--color-quotes)' }}>
              “
            </span>
            <span className="line-clamp-3">{quote.text}</span>
          </p>
          {(quote.author || quote.source) && (
            <footer className="mt-1.5 text-xs text-ink-soft">
              — {quote.author || 'Unknown'}
              {quote.source && <span className="text-ink-soft/70"> · {quote.source}</span>}
            </footer>
          )}
        </blockquote>
        <div className="flex shrink-0 items-center gap-1" onClick={(event) => event.stopPropagation()}>
          {actions}
          <button
            type="button"
            aria-label={quote.pinned ? 'Unpin from board' : 'Pin to board'}
            data-tip={quote.pinned ? 'Unpin from the board' : 'Pin to the board — it stays up until you unpin it'} data-tip-align="end"
            onClick={async () => {
              await service.togglePinned(quote.id)
              onChanged()
            }}
            className={cn(
              'flex size-8 items-center justify-center rounded-control transition-colors duration-150 hover:bg-surface-2',
              quote.pinned ? 'text-[color:var(--color-quotes)]' : 'text-ink-soft/60',
            )}
          >
            <Pin className="size-4" fill={quote.pinned ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            aria-label={quote.favorite ? 'Unfavorite quote' : 'Favorite quote'}
            data-tip={quote.favorite ? 'Remove from favorites' : 'Add to favorites'} data-tip-align="end"
            onClick={async () => {
              await service.toggleFavorite(quote.id)
              onChanged()
            }}
            className={cn(
              'flex size-8 items-center justify-center rounded-control transition-colors duration-150 hover:bg-surface-2',
              quote.favorite ? 'text-[color:var(--color-quotes)]' : 'text-ink-soft/60',
            )}
          >
            <Heart className="size-4" fill={quote.favorite ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>
      {(quote.theme || quote.occasion || quote.tags.length > 0) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {quote.theme && <Tag accent="var(--color-quotes)">{quote.theme}</Tag>}
          {quote.occasion && <Tag>{quote.occasion}</Tag>}
          {quote.tags.slice(0, 3).map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
          {quote.tags.length > 3 && <Tag>+{quote.tags.length - 3}</Tag>}
        </div>
      )}
    </Card>
  )
}
