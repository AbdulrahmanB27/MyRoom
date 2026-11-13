import { Check, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { HOME_STATE } from '@/core/settings/DefaultViewRoute'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, Input, Tabs } from '@/design/components'
import { comboAria, useShortcut, useUnsavedEscape } from '@/design/keyboard'
import { useQuotesService } from '../hooks/useQuotes'

const tabs = [
  { id: 'library', label: 'Library', segment: '' },
  { id: 'themes', label: 'Themes', segment: 'themes' },
  { id: 'favorites', label: 'Favorites', segment: 'favorites' },
  { id: 'random', label: 'Random', segment: 'random' },
  { id: 'archived', label: 'Archived', segment: 'archived' },
]

export interface QuotesOutletContext {
  savedAt: number
}

export function useQuotesOutletContext(): QuotesOutletContext {
  // Outside the layout (a view a shell mounts on its own) no quote is saved from its form.
  return useOutletContext<QuotesOutletContext | undefined>() ?? NOTHING_SAVED
}

const NOTHING_SAVED: QuotesOutletContext = { savedAt: 0 }

/** Shared frame: quick quote saving + view tabs. */
export function QuotesLayout() {
  const base = useModuleBasePath('quotes')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const service = useQuotesService()
  // Typed and not saved yet: kept if you leave, there when you come back.
  const [text, setText, clearText] = useDraftState('quotes.new.text', '')
  const [author, setAuthor, clearAuthor] = useDraftState('quotes.new.author', '')
  const [flash, setFlash] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)
  const [savedAt, setSavedAt] = useState(0)
  const textRef = useRef<HTMLInputElement>(null)
  useShortcut('n', () => textRef.current?.focus(), { label: 'New quote', scope: 'view' })

  const segment = pathname.slice(base.length).split('/').filter(Boolean)[0] ?? ''
  const activeId = tabs.find((tab) => tab.segment === segment)?.id ?? 'library'

  async function save() {
    if (!text.trim()) return
    // Cleared at once (no double save on a second Enter); put back if the save fails.
    const sent = { text, author }
    clearText()
    clearAuthor()
    // Back to the words: the next quote is typed there, never into Author.
    textRef.current?.focus()
    await service.captureQuote(sent).catch((error: unknown) => {
      setText((current) => (current.trim() ? current : sent.text))
      setAuthor((current) => (current.trim() ? current : sent.author))
      throw error
    })
    setFlash(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setFlash(false), 1500)
    setSavedAt(Date.now())
    if (activeId !== 'library') navigate(base, { state: HOME_STATE })
  }

  // Ctrl+S saves a typed quote; leaving keeps it as a draft.
  useUnsavedEscape({ dirty: text.trim() !== '', kept: true, onSave: () => void save(), saveLabel: 'Save quote' })

  return (
    <div className="space-y-6">
      {/* On a phone the words take the full width, the author and the button share a row under them. */}
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <Input
          ref={textRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Type or paste a quote"
          aria-label="Quote text"
          aria-keyshortcuts={comboAria('n')}
          autoComplete="off"
          className="col-span-2 w-full sm:w-auto sm:min-w-56 sm:flex-[2]"
        />
        <Input
          value={author}
          onChange={(event) => setAuthor(event.target.value)}
          placeholder="Author (optional)"
          aria-label="Quote author"
          autoComplete="off"
          className="w-full min-w-0 sm:w-auto sm:min-w-32 sm:flex-1"
        />
        {/* Done is no disabled button: the fields have just been cleared, but this is a success. */}
        <Button type="submit" variant="primary" disabled={!flash && !text.trim()} done={flash} className="shrink-0">
          {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
          {flash ? 'Saved' : 'Save quote'}
        </Button>
      </form>
      <Tabs
        items={tabs}
        activeId={activeId}
        accent="var(--color-quotes)"
        onSelect={(id) => {
          const tab = tabs.find((candidate) => candidate.id === id)
          navigate(tab?.segment ? `${base}/${tab.segment}` : base, { state: { home: !tab?.segment } })
        }}
      />
      <Outlet context={{ savedAt } satisfies QuotesOutletContext} />
    </div>
  )
}
