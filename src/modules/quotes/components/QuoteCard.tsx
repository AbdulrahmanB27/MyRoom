import { Heart, Pin, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { IconButton, Tag } from '@/design/components'
import { deleteQuoteAsked, useQuotesService } from '../hooks/useQuotes'
import type { Quote } from '../schema'

export function QuoteCard({ quote, onChanged, actions, onFavoriteToggled }: {
  quote: Quote
  onChanged: () => void
  actions?: ReactNode
  /** After the heart toggles, with the quote as it now is (Favorites offers an undo when one leaves). */
  onFavoriteToggled?: (quote: Quote) => void
}) {
  const navigate = useNavigate()
  const base = useModuleBasePath('quotes')
  const service = useQuotesService()

  const open = () => navigate(`${base}/quote/${quote.id}`)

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
      className="cursor-pointer rounded-panel border border-line bg-surface px-4 py-3 transition-colors duration-150 hover:border-line-strong"
    >
      <div className="flex items-start justify-between gap-3">
        {/* The opening mark hangs in the gutter, so it never sits on a line of its own. */}
        <blockquote className="relative min-w-0 pl-5">
          <span
            aria-hidden
            className="absolute -top-1 left-0 text-3xl leading-none font-bold"
            style={{ color: 'var(--color-quotes)' }}
          >
            “
          </span>
          <p className="line-clamp-3 text-sm leading-snug font-medium text-ink [overflow-wrap:anywhere]">{quote.text}</p>
          {(quote.author || quote.source) && (
            <footer className="mt-1 text-xs text-ink-soft">
              — {quote.author || 'Unknown'}
              {quote.source && <span className="text-ink-faint"> · {quote.source}</span>}
            </footer>
          )}
        </blockquote>
        {/* The negative margin centres the buttons on the first line without making the card taller. */}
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
      </div>
      {(quote.theme || quote.occasion || quote.tags.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-5">
          {quote.theme && <Tag accent="var(--color-quotes)">{quote.theme}</Tag>}
          {quote.occasion && <Tag>{quote.occasion}</Tag>}
          {quote.tags.slice(0, 3).map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
          {quote.tags.length > 3 && <Tag>+{quote.tags.length - 3}</Tag>}
        </div>
      )}
    </div>
  )
}
