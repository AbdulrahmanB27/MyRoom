import { Archive, ArchiveRestore, ArrowLeft, Check, Heart, Pin } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { useDraftedForm } from '@/core/drafts/useDraft'
import { Button, DraftNotice, Input, Panel, SectionHeader, TagInput, Textarea } from '@/design/components'
import { cn } from '@/design/cn'
import { useUnsavedEscape } from '@/design/keyboard'
import { useQuotesService } from '../hooks/useQuotes'

interface Draft {
  text: string
  author: string
  source: string
  theme: string
  occasion: string
  tags: string[]
}

export function QuoteDetailView() {
  const { quoteId = '' } = useParams()
  const navigate = useNavigate()
  const base = useModuleBasePath('quotes')
  const service = useQuotesService()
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

  // Esc goes back to the library like the Quotes button does — an unsaved edit stays as a draft; Ctrl+S saves.
  useUnsavedEscape({ dirty, kept: true, onLeave: () => navigate(base), onSave: () => void save() })

  // Loading — and for the moment between the record arriving and its form filling in.
  if (quote === undefined || (quote && !draft)) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (quote === null || !draft) {
    return (
      <div className="py-10 text-center text-sm text-ink-soft">
        This quote no longer exists.{' '}
        <Link to={base} className="underline underline-offset-4">
          Back to the library
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-1 md:p-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(base)}
          className="flex items-center gap-1.5 text-sm text-ink-soft transition-colors duration-150 hover:text-ink"
        >
          <ArrowLeft className="size-4" /> Quotes
        </button>
        <div className="relative flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              await service.toggleFavorite(quote.id)
              refresh()
            }}
          >
            <Heart
              className={cn('size-4', quote.favorite && 'text-[color:var(--color-quotes)]')}
              fill={quote.favorite ? 'currentColor' : 'none'}
            />
            {quote.favorite ? 'Favorited' : 'Favorite'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            data-tip="A pinned quote holds the board until you unpin it"
            onClick={async () => {
              await service.togglePinned(quote.id)
              refresh()
            }}
          >
            <Pin
              className={cn('size-4', quote.pinned && 'text-[color:var(--color-quotes)]')}
              fill={quote.pinned ? 'currentColor' : 'none'}
            />
            {quote.pinned ? 'Pinned' : 'Pin'}
          </Button>
          {quote.archived ? (
            <Button
              size="sm"
              variant="ghost"
              data-tip="Back onto the lists"
              data-tip-align="end"
              onClick={async () => {
                await service.restoreQuote(quote.id)
                refresh()
              }}
            >
              <ArchiveRestore className="size-4" /> Restore
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              data-tip="Off the lists, never deleted — Archived has it if you want it back"
              data-tip-align="end"
              onClick={async () => {
                await service.archiveQuote(quote.id)
                navigate(base)
              }}
            >
              <Archive className="size-4" /> Archive
            </Button>
          )}
          <Button size="sm" variant="primary" disabled={!savable} onClick={save}>
            {saved ? <Check className="size-4" /> : null}
            {saved ? 'Saved' : 'Save'}
          </Button>
          <DraftNotice
            show={dirty}
            restored={restored}
            onDiscard={discard}
            className="absolute top-full right-0 z-10 mt-1.5"
          />
        </div>
      </div>

      <Panel className="space-y-4">
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-soft">The words</span>
          <Textarea
            value={draft.text}
            onChange={(event) => edit({ text: event.target.value })}
            rows={4}
            aria-label="Quote text"
            className="font-display text-lg leading-snug"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-soft">Author</span>
            <Input value={draft.author} onChange={(event) => edit({ author: event.target.value })} aria-label="Author" />
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-soft">Source</span>
            <Input
              value={draft.source}
              onChange={(event) => edit({ source: event.target.value })}
              placeholder="Book, talk, letter…"
              aria-label="Source"
            />
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-soft">Theme</span>
            <Input
              value={draft.theme}
              onChange={(event) => edit({ theme: event.target.value })}
              list="quote-themes"
              placeholder="discipline, craft, patience…"
              aria-label="Theme"
            />
            <datalist id="quote-themes">
              {themes.map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-soft">Occasion</span>
            <Input
              value={draft.occasion}
              onChange={(event) => edit({ occasion: event.target.value })}
              list="quote-occasions"
              placeholder="hard days, starting something…"
              aria-label="Occasion"
            />
            <datalist id="quote-occasions">
              {occasions.map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
          </div>
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-soft">Tags</span>
          <TagInput tags={draft.tags} onChange={(tags) => edit({ tags })} draftKey={`quotes.quote.${quote.id}.tag`} />
        </div>
      </Panel>

      <LinkedItemsPanel module="quotes" type="quote" id={quote.id} />

      <SectionHeader title="" description={`Saved ${new Date(quote.createdAt).toLocaleDateString()}`} />
    </div>
  )
}
