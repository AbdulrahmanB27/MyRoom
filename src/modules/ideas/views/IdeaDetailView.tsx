import { Archive, ArchiveRestore, ArrowLeft, Check, Star } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
import { formatDate } from '@/core/utils/formatDate'
import { Button, Input, Panel, Select, TagInput, Textarea, UnsavedNotice } from '@/design/components'
import { cn } from '@/design/cn'
import { keepTypedFields } from '@/core/utils/drafts'
import { useUnsavedEscape } from '@/design/keyboard'
import { PromptHelperPanel } from '../components/PromptHelperPanel'
import { useIdeasService } from '../hooks/useIdeas'
import { ideasSettingsDefaults } from '../settings'
import type { IdeaStatus } from '../schema'

const statusOptions: { value: IdeaStatus; label: string }[] = [
  { value: 'inbox', label: 'Inbox' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
]

interface Draft {
  title: string
  quickNote: string
  details: string
  category: string
  tags: string[]
  collectionId: string
}

/** Where a rough capture grows into an organized record. */
export function IdeaDetailView() {
  const { ideaId = '' } = useParams()
  const navigate = useNavigate()
  const base = useModuleBasePath('ideas')
  const service = useIdeasService()
  const prefs = useModuleSettings('ideas', ideasSettingsDefaults)

  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  // undefined = loading, null = not found (getIdea resolves undefined for missing). A refresh keeps
  // the form mounted, so Ctrl+S leaves you in the field you were typing in.
  const idea = useAsyncValue(
    () => service.getIdea(ideaId).then((found) => found ?? null),
    [service, ideaId, version],
    { keepPrevious: true },
  )
  const collections = useAsyncValue(() => service.listCollections(), [service]) ?? []
  const categories = useAsyncValue(() => service.listCategories(), [service]) ?? []

  const [draft, setDraft] = useState<Draft | null>(null)
  const [saved, setSaved] = useState(false)
  // What the last save sent: its reload keeps anything typed since (keepTyped).
  const sent = useRef<Draft>(undefined)

  useEffect(() => {
    if (idea) {
      const snapshot = sent.current
      sent.current = undefined
      setDraft((current) =>
        keepTypedFields(current, snapshot, {
          title: idea.title,
          quickNote: idea.quickNote,
          details: idea.details,
          category: idea.category,
          tags: idea.tags,
          collectionId: idea.collectionId ?? '',
        }),
      )
    }
  }, [idea])

  const dirty = Boolean(
    idea &&
      draft &&
      (draft.title !== idea.title ||
        draft.quickNote !== idea.quickNote ||
        draft.details !== idea.details ||
        draft.category !== idea.category ||
        draft.collectionId !== (idea.collectionId ?? '') ||
        JSON.stringify(draft.tags) !== JSON.stringify(idea.tags)),
  )

  async function save() {
    if (!draft || !dirty) return
    sent.current = draft
    await service.updateIdea(ideaId, {
      title: draft.title,
      quickNote: draft.quickNote,
      details: draft.details,
      category: draft.category,
      tags: draft.tags,
      collectionId: draft.collectionId || undefined,
    })
    refresh()
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  // Esc goes back to the list like the link does; Ctrl+S saves.
  const confirming = useUnsavedEscape({ dirty, onLeave: () => navigate(base), onSave: () => void save() })

  if (idea === undefined) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (idea === null || !draft) {
    return (
      <div className="space-y-4 py-10 text-center text-sm text-ink-soft">
        <p>This idea does not exist (anymore).</p>
        <Link to={base} className="underline underline-offset-4">
          Back to Ideas
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={base}
          className="flex items-center gap-1.5 text-sm text-ink-soft transition-colors duration-150 hover:text-ink"
        >
          <ArrowLeft className="size-4" /> Ideas
        </Link>
        <div className="relative flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              await service.togglePinned(ideaId)
              refresh()
            }}
            className={cn(idea.pinned && 'text-[color:var(--color-ideas)]')}
          >
            <Star className="size-4" fill={idea.pinned ? 'currentColor' : 'none'} />
            {idea.pinned ? 'Pinned' : 'Pin'}
          </Button>
          {idea.archived ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await service.restoreIdea(ideaId)
                refresh()
              }}
            >
              <ArchiveRestore className="size-4" /> Restore
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await service.archiveIdea(ideaId)
                refresh()
              }}
            >
              <Archive className="size-4" /> Archive
            </Button>
          )}
          <Button size="sm" variant="primary" disabled={!dirty} onClick={save}>
            {saved ? <Check className="size-4" /> : null}
            {saved ? 'Saved' : 'Save'}
          </Button>
          <UnsavedNotice show={confirming} className="absolute top-full right-0 z-10 mt-2" />
        </div>
      </div>

      <Panel className="space-y-4">
        <Input
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          aria-label="Idea title"
          className="text-base font-semibold"
        />
        <Input
          value={draft.quickNote}
          onChange={(event) => setDraft({ ...draft, quickNote: event.target.value })}
          placeholder="Quick note — a one-line summary"
          aria-label="Quick note"
        />
        <Textarea
          value={draft.details}
          onChange={(event) => setDraft({ ...draft, details: event.target.value })}
          placeholder="Details — expand the idea when inspiration returns"
          aria-label="Details"
          rows={7}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-ink-soft">Category</span>
            <Input
              value={draft.category}
              onChange={(event) => setDraft({ ...draft, category: event.target.value })}
              placeholder="e.g. engineering, business"
              list="idea-categories"
              aria-label="Category"
            />
            <datalist id="idea-categories">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-ink-soft">Collection</span>
            <Select
              value={draft.collectionId}
              onChange={(event) => setDraft({ ...draft, collectionId: event.target.value })}
              aria-label="Collection"
              className="w-full"
            >
              <option value="">No collection</option>
              {collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.name}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium text-ink-soft">Tags</span>
          <TagInput tags={draft.tags} onChange={(tags) => setDraft({ ...draft, tags })} />
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium text-ink-soft">Status</span>
          <div className="flex gap-1 rounded-control border border-line bg-surface-2/50 p-1">
            {statusOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={async () => {
                  await service.setStatus(ideaId, option.value)
                  refresh()
                }}
                className={cn(
                  'flex-1 rounded-[7px] px-3 py-1.5 text-sm transition-colors duration-150',
                  idea.status === option.value
                    ? 'bg-surface font-medium text-ink shadow-soft'
                    : 'text-ink-soft hover:text-ink',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-ink-soft/70">
          Captured {formatDate(idea.createdAt)} · Updated {formatDate(idea.updatedAt)}
          {idea.completedAt && ` · Completed ${formatDate(idea.completedAt)}`}
          {idea.archivedAt && ` · Archived ${formatDate(idea.archivedAt)}`}
        </p>
      </Panel>

      {prefs?.promptHelpers !== false && <PromptHelperPanel idea={idea} />}
      <LinkedItemsPanel module="ideas" type="idea" id={idea.id} />
    </div>
  )
}
