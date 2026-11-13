import { Heart, Pin, Quote as QuoteIcon, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { Button, EmptyState, IconButton, LoadingState, Panel, SectionHeader } from '@/design/components'
import { accentWash } from '@/design/color'
import { cn } from '@/design/cn'
import { showToast } from '@/design/toasts'
import { QuoteCard } from '../components/QuoteCard'
import { LibrarySearch } from '../components/QuoteLibrary'
import { useQuoteLibrary, type QuoteLibrary } from '../hooks/useQuoteLibrary'
import { quotesChanged, useQuotesService } from '../hooks/useQuotes'
import { getQuotesBoard, type QuotesBoard } from '../services/board'
import type { Quote } from '../schema'
import { toastText } from '../utils/toastText'

const ACCENT = 'var(--color-quotes)'
/** A column of the wall is this wide at least (px): about 55 characters of reading text. */
const COLUMN_MIN = 340
const GAP = 16

const quotesWord = (n: number) => `${n} ${n === 1 ? 'quote' : 'quotes'}`

/** How many columns of `min` px (with the gap between) fit the element's width, measured as it changes. */
function useColumnCount(ref: RefObject<HTMLElement | null>, min: number): number {
  const [count, setCount] = useState(1)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => setCount(Math.max(1, Math.floor((element.clientWidth + GAP) / (min + GAP))))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, min])
  return count
}

/**
 * Quotes full screen (manifest `fullView`): the library as a reading wall —
 * every quote whole, at reading size, in staggered columns that keep the
 * sort's order across them — searched, sorted and narrowed by its themes,
 * occasions and tags right above it; beside it the quote on the board and
 * the favorites. The wall and the rail scroll on their own.
 */
export function QuotesFullView() {
  const library = useQuoteLibrary()
  const service = useQuotesService()
  const storage = useStorage()
  const keep = { keepPrevious: true }
  const { revision } = library
  const board = useAsyncValue(() => getQuotesBoard(storage), [storage, revision], keep)
  const favorites = useAsyncValue(
    () => service.listQuotes({ view: 'favorites', sort: 'updated' }),
    [service, revision],
    keep,
  )
  const themes = useAsyncValue(() => service.themeGroups(), [service, revision], keep)

  if (!board || !favorites || !themes) return <LoadingState />
  if (board.totalCount === 0 && !library.filtering) {
    return (
      <div className="mx-auto max-w-2xl pt-6">
        <EmptyState
          icon={QuoteIcon}
          accent={ACCENT}
          title="Your library is empty"
          description="Save the words worth keeping close above — they collect here, and the best of them go up on the board."
        />
      </div>
    )
  }

  const shown = library.quotes?.length ?? 0
  const counts = new Map(themes.map(({ theme, count }) => [theme, count]))

  return (
    <div className="grid gap-6 lg:h-[calc(100dvh-15.75rem)] lg:min-h-[32rem] lg:grid-cols-[minmax(0,1fr)_24rem]">
      <section aria-label="Library" className="flex min-h-0 min-w-0 flex-col gap-3">
        <SectionHeader
          title="Library"
          description={
            library.filtering
              ? `${shown} of ${quotesWord(board.totalCount)}`
              : `${quotesWord(board.totalCount)} · ${favorites.length} ${favorites.length === 1 ? 'favorite' : 'favorites'}`
          }
          actions={
            library.filtering && (
              <Button size="sm" variant="ghost" onClick={library.clearAll}>
                <X className="size-4" /> Show all
              </Button>
            )
          }
        />
        <Panel className="space-y-3 p-3">
          <LibrarySearch library={library} />
          <Browse library={library} counts={counts} />
        </Panel>
        {/* Its own scroll: a long library never pushes the rail away. Padded so focus rings aren't clipped. */}
        <div className="-m-1 min-h-0 flex-1 overflow-y-auto p-1">
          <Wall library={library} />
        </div>
      </section>

      <aside aria-label="The board and favorites" className="-m-1 flex min-h-0 min-w-0 flex-col gap-4 overflow-y-auto p-1">
        <BoardQuote board={board} onChanged={library.refresh} />
        <Favorites favorites={favorites} onChanged={library.refresh} />
      </aside>
    </div>
  )
}

/** The library in staggered columns, dealt across them in order so the sort reads left to right. */
function Wall({ library }: { library: QuoteLibrary }) {
  const ref = useRef<HTMLDivElement>(null)
  const columns = useColumnCount(ref, COLUMN_MIN)
  const { quotes, empty } = library
  return (
    <div ref={ref}>
      {quotes === undefined ? (
        <LoadingState />
      ) : quotes.length === 0 ? (
        <EmptyState
          icon={QuoteIcon}
          accent={ACCENT}
          title={empty.emptyTitle}
          description={empty.emptyDescription}
          action={empty.emptyAction}
        />
      ) : (
        <div className="flex items-start" style={{ gap: GAP }}>
          {Array.from({ length: columns }, (_, column) => (
            <div key={column} className="flex min-w-0 flex-1 flex-col" style={{ gap: GAP }}>
              {quotes
                .filter((_, index) => index % columns === column)
                .map((quote) => (
                  <QuoteCard key={quote.id} quote={quote} onChanged={library.refresh} variant="wall" />
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * The library's themes, occasions and tags as chips that narrow the wall
 * — one of each kind at a time, a second press lets go. Nothing tagged
 * yet, nothing shown.
 */
function Browse({ library, counts }: { library: QuoteLibrary; counts: Map<string, number> }) {
  const { themes, occasions, tags } = library
  if (themes.length === 0 && occasions.length === 0 && tags.length === 0) return null
  const group = (label: string, values: string[], value: string, set: (value: string) => void, count?: boolean) =>
    values.length > 0 && (
      <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-ink-faint">{label}</span>
        {values.map((option) => (
          <Chip key={option} pressed={value === option} onClick={() => set(value === option ? '' : option)}>
            {option}
            {count && <span className="text-ink-faint tabular-nums">{counts.get(option) ?? 0}</span>}
          </Chip>
        ))}
      </div>
    )
  return (
    <div className="flex flex-wrap items-start gap-x-6 gap-y-2 px-1">
      {group('Themes', themes, library.theme, library.setTheme, true)}
      {group('Occasions', occasions, library.occasion, library.setOccasion)}
      {group('Tags', tags, library.tag, library.setTag)}
    </div>
  )
}

/** A filter that is on or off: the module's accent washed in, with a ring of it, while on. */
function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors duration-150',
        "relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5 pointer-coarse:before:content-['']",
        pressed ? 'border-transparent text-ink' : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
      )}
      style={
        pressed
          ? { backgroundColor: accentWash(ACCENT), boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${ACCENT} 45%, transparent)` }
          : undefined
      }
    >
      {children}
    </button>
  )
}

/** What holds the board now — pinned, the day's, or drawn at random — given room to read, and the pin beside it. */
function BoardQuote({ board, onChanged }: { board: QuotesBoard; onChanged: () => void }) {
  const service = useQuotesService()
  const navigate = useNavigate()
  const base = useModuleBasePath('quotes')
  const quote = board.surfaced
  if (!quote) return null
  const why = quote.pinned ? 'Pinned to the board' : board.mode === 'daily' ? 'Quote of the day' : 'On the board today'
  const size = quote.text.length > 220 ? 'text-base' : quote.text.length > 120 ? 'text-lg' : 'text-xl'
  return (
    <Panel className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Pin className="size-4 shrink-0" style={{ color: ACCENT }} fill={quote.pinned ? 'currentColor' : 'none'} />
          {why}
        </h3>
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={quote.pinned}
          data-tip={quote.pinned ? 'Let the board rotate again' : 'Keep this one up until you unpin it'}
          data-tip-align="end"
          onClick={async () => {
            await service.togglePinned(quote.id)
            onChanged()
          }}
        >
          {quote.pinned ? 'Unpin' : 'Pin it'}
        </Button>
      </div>
      <button
        type="button"
        onClick={() => navigate(`${base}/quote/${quote.id}`)}
        className="block w-full rounded-control text-left"
        aria-label={`Open ${toastText(quote.text)}`}
      >
        <blockquote className="relative pl-6">
          <span aria-hidden className="absolute -top-1 left-0 text-4xl leading-none font-bold" style={{ color: ACCENT }}>
            “
          </span>
          <p className={cn('font-display leading-snug font-semibold tracking-tight text-ink [overflow-wrap:anywhere]', size)}>
            {quote.text}
          </p>
          <footer className="mt-3 text-sm text-ink-soft">
            — {quote.author || 'Unknown'}
            {quote.source && <span className="text-ink-faint"> · {quote.source}</span>}
          </footer>
        </blockquote>
      </button>
    </Panel>
  )
}

/** The hearted quotes, last touched first, each a line or two and its heart — un-hearting offers it back. */
function Favorites({ favorites, onChanged }: { favorites: Quote[]; onChanged: () => void }) {
  const service = useQuotesService()
  const base = useModuleBasePath('quotes')

  async function unfavorite(quote: Quote) {
    await service.setFavorite(quote.id, false)
    onChanged()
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
  }

  return (
    <Panel className="space-y-2">
      <h3 className="flex items-baseline justify-between gap-3 text-sm font-semibold">
        <span className="flex items-center gap-2">
          <Heart className="size-4 shrink-0" style={{ color: ACCENT }} fill="currentColor" />
          Favorites
        </span>
        {favorites.length > 0 && (
          <Link
            to={`${base}/favorites`}
            className="text-xs font-normal text-ink-soft underline-offset-4 hover:text-ink hover:underline"
          >
            All {favorites.length}
          </Link>
        )}
      </h3>
      {favorites.length === 0 ? (
        <p className="text-sm text-ink-soft">Heart the quotes that hit hardest — they stay close here.</p>
      ) : (
        <ul className="-mx-2 divide-y divide-line">
          {favorites.map((quote) => (
            <li key={quote.id} className="flex items-start gap-1">
              <Link
                to={`${base}/quote/${quote.id}`}
                className="min-w-0 flex-1 rounded-control px-2 py-2 transition-colors duration-150 hover:bg-surface-2/60"
              >
                <span className="line-clamp-2 text-sm text-ink [overflow-wrap:anywhere]">{quote.text}</span>
                <span className="mt-0.5 block truncate text-xs text-ink-faint">— {quote.author || 'Unknown'}</span>
              </Link>
              <IconButton
                size="sm"
                label="Remove from favorites"
                aria-pressed
                active
                accent={ACCENT}
                tipAlign="end"
                className="mt-1.5"
                onClick={() => void unfavorite(quote)}
              >
                <Heart className="size-4" fill="currentColor" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
