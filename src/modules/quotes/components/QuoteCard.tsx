import { Heart, Pin, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { IconButton, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { deleteQuoteAsked, useQuotesService } from '../hooks/useQuotes'
import type { Quote } from '../schema'

export function QuoteCard({ quote, onChanged, actions, onFavoriteToggled, variant = 'row' }: {
  quote: Quote
  onChanged: () => void
  actions?: ReactNode
  /** After the heart toggles, with the quote as it now is (Favorites offers an undo when one leaves). */
  onFavoriteToggled?: (quote: Quote) => void
  /**
   * 'row' (default): a list row, the words clipped at three lines beside the actions. 'wall': the
   * full view's reading wall — the words whole at reading size, the actions down by the tags.
   */
  variant?: 'row' | 'wall'
}) {
  const navigate = useNavigate()
  const base = useModuleBasePath('quotes')
  const service = useQuotesService()
  const wall = variant === 'wall'

  const open = () => navigate(`${base}/quote/${quote.id}`)

  const buttons = (
    // The negative margin centres the buttons on their line without making the card taller.
    <div
      className="-my-1.5 -mr-1.5 flex shrink-0 items-center gap-0.5 pointer-coarse:-my-2.5"
      onClick={(event) => event.stopPropagation()}
    >
      {actions}
      {/* Pinning and favoriting are for the library — an archived quote only gets restored or deleted. */}
      {!quote.archived && (
        <>
          <IconButton
            size="sm"
            label="Pin to board"
            aria-pressed={quote.pinned}
            active={quote.pinned}
            accent="var(--color-quotes)"
            data-tip={quote.pinned ? 'Unpin from the board' : 'Pin to the board — it stays up until you unpin it'}
            tipAlign="end"
            onClick={async () => {
              await service.togglePinned(quote.id)
              onChanged()
            }}
          >
            <Pin className="size-4" fill={quote.pinned ? 'currentColor' : 'none'} />
          </IconButton>
          <IconButton
            size="sm"
            label="Favorite"
            aria-pressed={quote.favorite}
            active={quote.favorite}
            accent="var(--color-quotes)"
            data-tip={quote.favorite ? 'Remove from favorites' : 'Add to favorites'}
            tipAlign="end"
            onClick={async () => {
              const updated = await service.toggleFavorite(quote.id)
              onChanged()
              onFavoriteToggled?.(updated)
            }}
          >
            <Heart className="size-4" fill={quote.favorite ? 'currentColor' : 'none'} />
          </IconButton>
          {/* Delete is its own action, never archive first (Archived offers it beside Restore). */}
          <IconButton
            size="sm"
            tone="danger"
            label="Delete quote"
            tipAlign="end"
            onClick={() => void deleteQuoteAsked(service, quote)}
          >
            <Trash2 className="size-4" />
          </IconButton>
        </>
      )}
    </div>
  )
  const tagged = Boolean(quote.theme || quote.occasion || quote.tags.length > 0)
  const tags = tagged && (
    <div className={cn('flex flex-wrap items-center gap-1.5', !wall && 'mt-2 pl-5')}>
      {quote.theme && <Tag accent="var(--color-quotes)">{quote.theme}</Tag>}
      {quote.occasion && <Tag>{quote.occasion}</Tag>}
      {quote.tags.slice(0, 3).map((tag) => (
        <Tag key={tag}>{tag}</Tag>
      ))}
      {quote.tags.length > 3 && <Tag>+{quote.tags.length - 3}</Tag>}
    </div>
  )

  return (
    // A list row, not a raised card: flat paper with a hairline that firms up on hover.
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        open()
      }}
      className={cn(
        'cursor-pointer rounded-panel border border-line bg-surface transition-colors duration-150 hover:border-line-strong',
        wall ? 'px-5 pt-4 pb-3' : 'px-4 py-3',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        {/* The opening mark hangs in the gutter, so it never sits on a line of its own. */}
        <blockquote className={cn('relative min-w-0', wall ? 'pl-6' : 'pl-5')}>
          <span
            aria-hidden
            className={cn('absolute left-0 leading-none font-bold', wall ? '-top-1 text-4xl' : '-top-1 text-3xl')}
            style={{ color: 'var(--color-quotes)' }}
          >
            “
          </span>
          <p
            className={cn(
              'text-ink [overflow-wrap:anywhere]',
              wall ? 'text-base leading-relaxed' : 'line-clamp-3 text-sm leading-snug font-medium',
            )}
          >
            {quote.text}
          </p>
          {(quote.author || quote.source) && (
            <footer className={cn('text-ink-soft', wall ? 'mt-2 text-sm' : 'mt-1 text-xs')}>
              — {quote.author || 'Unknown'}
              {quote.source && <span className="text-ink-faint"> · {quote.source}</span>}
            </footer>
          )}
        </blockquote>
        {!wall && buttons}
      </div>
      {wall ? (
        // The words keep the card's width; the tags and the actions share the last line.
        <div className="mt-3 flex items-center justify-between gap-3 pl-6">
          <div className="min-w-0">{tags}</div>
          {buttons}
        </div>
      ) : (
        tags
      )}
    </div>
  )
}
