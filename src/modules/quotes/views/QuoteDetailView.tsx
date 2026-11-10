import { Archive, ArchiveRestore, Check, Heart, Pin, Quote as QuoteIcon, Trash2 } from 'lucide-react'
import { useId, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { formatDate } from '@/core/utils/formatDate'
import { useDraftedForm } from '@/core/drafts/useDraft'
import {
  Button,
  DetailToolbar,
  DraftNotice,
  IconButton,
  Input,
  LoadingState,
  Panel,
  TagInput,
  TitleField,
} from '@/design/components'
import { fieldFocus } from '@/design/components/field'
import { cn } from '@/design/cn'
import { useUnsavedEscape } from '@/design/keyboard'
import { showToast } from '@/design/toasts'
import { deleteQuoteAsked, quotesChanged, useQuotesService } from '../hooks/useQuotes'
import { toastText } from '../utils/toastText'

interface Draft {
  text: string
  author: string
  source: string
  theme: string
  occasion: string
  tags: string[]
}

// Every field's label: small, the same everywhere on the page.
const labelClass = 'mb-1 block text-xs font-medium text-ink-soft'

/** One quote: its words as a poster you can edit in place, the rest as a short form under it. */
export function QuoteDetailView() {
  const { quoteId = '' } = useParams()
  const navigate = useNavigate()
  const base = useModuleBasePath('quotes')
  const service = useQuotesService()
  const ids = useId()
  const authorRef = useRef<HTMLInputElement>(null)
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)

  // undefined = loading, null = not found. A refresh keeps the page mounted (focus stays put on Ctrl+S).
  const quote = useAsyncValue(
    () => service.getQuote(quoteId).then((found) => found ?? null),
    [service, quoteId, version],
    { keepPrevious: true },
  )

  const themes = useAsyncValue(() => service.listThemes(), [service]) ?? []
  const occasions = useAsyncValue(() => service.listOccasions(), [service]) ?? []

  // The stored quote in the form's shape; unsaved edits stay a draft if you leave.
  const stored = useMemo<Draft | null>(
    () =>
      quote
        ? {
            text: quote.text,
            author: quote.author,
            source: quote.source,
            theme: quote.theme,
            occasion: quote.occasion,
            tags: quote.tags,
          }
        : null,
    [quote],
  )
  const { draft, setDraft, dirty, restored, discard, save: saveDraft } = useDraftedForm('quotes.quote', quote?.id, stored)
  const [saved, setSaved] = useState(false)
  const edit = (patch: Partial<Draft>) => draft && setDraft({ ...draft, ...patch })
  // A quote needs its words: until it has them, the edit waits as a draft.
  const savable = dirty && Boolean(draft?.text.trim())

  async function save() {
    if (!quote || !savable) return
    await saveDraft((value) => service.updateQuote(quote.id, value))
    refresh()
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  // Esc goes back to the library like the back link does — an unsaved edit stays as a draft; Ctrl+S saves.
  useUnsavedEscape({ dirty, kept: true, onLeave: () => navigate(base), onSave: () => void save() })

  // Loading — and for the moment between the record arriving and its form filling in.
  if (quote === undefined || (quote && !draft)) return <LoadingState />
  if (quote === null || !draft) {
    return (
      <div className="space-y-4 py-10 text-center text-sm text-ink-soft">
        <p>This quote no longer exists.</p>
        <Link to={base} className="underline underline-offset-4">
          Back to the library
        </Link>
      </div>
    )
  }

  // Archive takes it off every list, so the page goes back to one — with a way to undo.
  async function archive() {
    if (!quote) return
    await service.archiveQuote(quote.id)
    navigate(base)
    showToast({
      message: `Archived ${toastText(quote.text)}`,
      action: {
        label: 'Undo',
        run: async () => {
          await service.restoreQuote(quote.id)
          quotesChanged()
        },
      },
    })
  }

  // Gone for good, asked once; the page goes back to the library.
  async function remove() {
    if (!quote || !(await deleteQuoteAsked(service, quote))) return
    navigate(base)
    showToast({ message: `Deleted ${toastText(quote.text)}` })
  }

  // A long quote steps down a size, so the poster stays a poster and not a wall.
  // Sized by the saved words, so the text never jumps while it is being edited.
  const posterSize = quote.text.length > 140 ? 'lg' : 'xl'

  return (
    <div className="space-y-6">
      <DetailToolbar
        backTo={base}
        backLabel="Quotes"
        actions={
          <>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Favorite"
              aria-pressed={quote.favorite}
              data-tip={quote.favorite ? 'Remove from favorites' : 'Add to favorites'}
              onClick={async () => {
                await service.toggleFavorite(quote.id)
                refresh()
              }}
            >
              <Heart
                className="size-4"
                fill={quote.favorite ? 'currentColor' : 'none'}
                style={quote.favorite ? { color: 'var(--color-quotes)' } : undefined}
              />
              <span className="hidden sm:inline">{quote.favorite ? 'Favorited' : 'Favorite'}</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Pin to board"
              aria-pressed={quote.pinned}
              data-tip={quote.pinned ? 'Unpin from the board' : 'Pin to the board — it stays up until you unpin it'}
              onClick={async () => {
                await service.togglePinned(quote.id)
                refresh()
              }}
            >
              <Pin
                className="size-4"
                fill={quote.pinned ? 'currentColor' : 'none'}
                style={quote.pinned ? { color: 'var(--color-quotes)' } : undefined}
              />
              <span className="hidden sm:inline">{quote.pinned ? 'Pinned' : 'Pin'}</span>
            </Button>
            {quote.archived ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label="Restore"
                data-tip="Back onto the lists"
                data-tip-align="end"
                onClick={async () => {
                  await service.restoreQuote(quote.id)
                  refresh()
                }}
              >
                <ArchiveRestore className="size-4" /> <span className="hidden sm:inline">Restore</span>
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                aria-label="Archive"
                data-tip="Off the lists, never deleted — Archived has it if you want it back"
                data-tip-align="end"
                onClick={archive}
              >
                <Archive className="size-4" /> <span className="hidden sm:inline">Archive</span>
              </Button>
            )}
            <IconButton tone="danger" label="Delete quote" tipAlign="end" onClick={() => void remove()}>
              <Trash2 className="size-4" />
            </IconButton>
          </>
        }
        notice={<DraftNotice show={dirty} restored={restored} onDiscard={discard} />}
        primary={
          <Button size="sm" variant="primary" disabled={!saved && !savable} done={saved} onClick={save}>
            {saved && <Check className="size-4" />}
            {saved ? 'Saved' : 'Save'}
          </Button>
        }
      />

      {/* The words as a poster, edited where they stand. */}
      <Panel className="space-y-4 px-6 py-10 text-center sm:px-10">
        {quote.archived && <p className="text-xs text-ink-soft">Archived — off the lists until you restore it.</p>}
        <QuoteIcon aria-hidden className="mx-auto size-6" style={{ color: 'var(--color-quotes)' }} />
        <TitleField
          value={draft.text}
          onChange={(event) => edit({ text: event.target.value })}
          onEnter={() => authorRef.current?.focus()}
          size={posterSize}
          align="center"
          aria-label="Quote text"
          placeholder="The words"
        />
        {/* No gap: the field's own padding is the space after the dash. */}
        <div className="flex items-center justify-center text-sm text-ink-soft">
          <span aria-hidden>—</span>
          {/* Sized by what it holds, so the dash stays beside the name, centred under the words. */}
          <input
            ref={authorRef}
            value={draft.author}
            onChange={(event) => edit({ author: event.target.value })}
            placeholder="Author"
            aria-label="Author"
            autoComplete="off"
            className={cn(
              'max-w-full min-w-[6ch] rounded-control border border-transparent bg-transparent px-1.5 py-1 field-sizing-content',
              'text-ink-soft placeholder:text-ink-faint transition-[border-color,box-shadow] duration-150 hover:border-line',
              fieldFocus,
            )}
          />
        </div>
      </Panel>

      <Panel className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor={`${ids}-source`} className={labelClass}>
              Source
            </label>
            <Input
              id={`${ids}-source`}
              value={draft.source}
              onChange={(event) => edit({ source: event.target.value })}
              placeholder="Book, talk, letter…"
            />
          </div>
          <div>
            <label htmlFor={`${ids}-theme`} className={labelClass}>
              Theme
            </label>
            <Input
              id={`${ids}-theme`}
              value={draft.theme}
              onChange={(event) => edit({ theme: event.target.value })}
              list={`${ids}-themes`}
              placeholder="discipline, craft…"
            />
            <datalist id={`${ids}-themes`}>
              {themes.map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor={`${ids}-occasion`} className={labelClass}>
              Occasion
            </label>
            <Input
              id={`${ids}-occasion`}
              value={draft.occasion}
              onChange={(event) => edit({ occasion: event.target.value })}
              list={`${ids}-occasions`}
              placeholder="hard days…"
            />
            <datalist id={`${ids}-occasions`}>
              {occasions.map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
          </div>
        </div>
        <div>
          <span className={labelClass}>Tags</span>
          <TagInput tags={draft.tags} onChange={(tags) => edit({ tags })} draftKey={`quotes.quote.${quote.id}.tag`} />
        </div>
        <p className="text-xs text-ink-faint">
          Saved {formatDate(quote.createdAt)} · Updated {formatDate(quote.updatedAt)}
          {quote.archivedAt && ` · Archived ${formatDate(quote.archivedAt)}`}
        </p>
      </Panel>

      <LinkedItemsPanel module="quotes" type="quote" id={quote.id} />
    </div>
  )
}
