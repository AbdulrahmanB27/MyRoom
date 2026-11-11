import { Archive, ArchiveRestore, Check, Star, Trash2 } from 'lucide-react'
import { useId, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { useModuleSettings } from '@/core/settings/useModuleSettings'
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
  SegmentedControl,
  TagInput,
  Textarea,
  TitleField,
  type SegmentedOption,
  FolderPicker,
} from '@/design/components'
import { fieldFocus } from '@/design/components/field'
import { cn } from '@/design/cn'
import { useUnsavedEscape } from '@/design/keyboard'
import { showToast } from '@/design/toasts'
import { confirmDeleteIdea } from '../components/menu'
import { PromptHelperPanel } from '../components/PromptHelperPanel'
import { ideasChanged, useFolders, useIdeasService, useNewFolder } from '../hooks/useIdeas'
import { ideasSettingsDefaults } from '../settings'
import { toastTitle } from '../utils/toastTitle'
import type { IdeaStatus } from '../schema'

const statusOptions: SegmentedOption<IdeaStatus>[] = [
  { value: 'inbox', label: 'Inbox' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
]

// Every field's label: small, the same everywhere on the page.
const labelClass = 'mb-1 block text-xs font-medium text-ink-soft'

// The quick note reads as the idea's subtitle, not a form box: no border until
// hovered or focused, bleeding 8px each side so its text lines up with the page.
const quietField = cn(
  '-mx-2 block w-[calc(100%+1rem)] rounded-control border border-transparent bg-transparent px-2 py-1.5',
  'text-base text-ink placeholder:text-ink-faint transition-[border-color,box-shadow] duration-150 hover:border-line',
  fieldFocus,
)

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
  const newFolder = useNewFolder()
  const prefs = useModuleSettings('ideas', ideasSettingsDefaults)
  const ids = useId()
  const noteRef = useRef<HTMLInputElement>(null)
  // One status change at a time: a second press while the first writes would race it.
  const changingStatus = useRef(false)

  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  // undefined = loading, null = not found (getIdea resolves undefined for missing). A refresh keeps
  // the form mounted, so Ctrl+S leaves you in the field you were typing in.
  const idea = useAsyncValue(
    () => service.getIdea(ideaId).then((found) => found ?? null),
    [service, ideaId, version],
    { keepPrevious: true },
  )
  const folders = (useFolders() ?? []).map((folder) => ({ id: folder.id, name: folder.name, color: folder.color }))
  const categories = useAsyncValue(() => service.listCategories(), [service]) ?? []

  // The stored idea in the form's shape; unsaved edits stay a draft if you leave.
  const stored = useMemo<Draft | null>(
    () =>
      idea
        ? {
            title: idea.title,
            quickNote: idea.quickNote,
            details: idea.details,
            category: idea.category,
            tags: idea.tags,
            collectionId: idea.collectionId ?? '',
          }
        : null,
    [idea],
  )
  const { draft, setDraft, dirty, restored, discard, save: saveDraft } = useDraftedForm('ideas.idea', idea?.id, stored)
  const [saved, setSaved] = useState(false)
  // An idea needs its title: until it has one, the edit waits as a draft.
  const savable = dirty && Boolean(draft?.title.trim())

  async function save() {
    if (!idea || !savable) return
    await saveDraft((value) =>
      service.updateIdea(idea.id, {
        title: value.title,
        quickNote: value.quickNote,
        details: value.details,
        category: value.category,
        tags: value.tags,
        collectionId: value.collectionId || undefined,
      }),
    )
    refresh()
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  // Esc goes back to the list like the link does — an unsaved edit stays as a draft; Ctrl+S saves.
  useUnsavedEscape({ dirty, kept: true, onLeave: () => navigate(base), onSave: () => void save() })

  // Loading — and for the moment between the record arriving and its form filling in.
  if (idea === undefined || (idea && !draft)) return <LoadingState />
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

  async function toggleStar() {
    if (!idea) return
    await service.togglePinned(idea.id)
    refresh()
  }

  async function changeStatus(status: IdeaStatus) {
    if (!idea || changingStatus.current) return
    changingStatus.current = true
    try {
      await service.setStatus(idea.id, status)
    } finally {
      changingStatus.current = false
    }
    refresh()
  }

  // Archive takes it off every list, so the page goes back to one — with a way to undo.
  async function archive() {
    if (!idea) return
    await service.archiveIdea(idea.id)
    navigate(base)
    showToast({
      message: `Archived ${toastTitle(idea.title)}`,
      action: {
        label: 'Undo',
        run: async () => {
          await service.restoreIdea(idea.id)
          ideasChanged()
        },
      },
    })
  }

  // Delete is its own action, archived or not: asked once, then back to the lists.
  async function remove() {
    if (!idea || !(await confirmDeleteIdea(idea.title))) return
    discard()
    await service.deleteIdea(idea.id)
    ideasChanged()
    navigate(base)
  }

  return (
    <div className="space-y-6">
      <DetailToolbar
        backTo={base}
        backLabel="Ideas"
        actions={
          <>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Star idea"
              aria-pressed={idea.pinned}
              data-tip={idea.pinned ? 'Unstar' : 'Star — collects it under Starred'}
              onClick={toggleStar}
            >
              <Star
                className="size-4"
                fill={idea.pinned ? 'currentColor' : 'none'}
                style={idea.pinned ? { color: 'var(--color-ideas)' } : undefined}
              />
              <span className="hidden sm:inline">{idea.pinned ? 'Starred' : 'Star'}</span>
            </Button>
            {idea.archived ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label="Restore"
                data-tip="Back onto the lists"
                data-tip-align="end"
                onClick={async () => {
                  await service.restoreIdea(idea.id)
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
            <IconButton tone="danger" label="Delete for good — asks first" aria-label="Delete" tipAlign="end" onClick={remove}>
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

      <Panel className="space-y-5">
        {idea.archived && (
          <p className="text-xs text-ink-soft">Archived — off the lists until you restore it.</p>
        )}

        {/* The idea itself reads as the page: its title, its one-line note, its details. */}
        <div className="space-y-4">
          <TitleField
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            onEnter={() => noteRef.current?.focus()}
            aria-label="Idea title"
            placeholder="Name the idea"
          />
          <div>
            <label htmlFor={`${ids}-note`} className={labelClass}>
              Quick note
            </label>
            <input
              id={`${ids}-note`}
              ref={noteRef}
              value={draft.quickNote}
              onChange={(event) => setDraft({ ...draft, quickNote: event.target.value })}
              placeholder="A one-line summary"
              autoComplete="off"
              className={quietField}
            />
          </div>
          <div>
            <label htmlFor={`${ids}-details`} className={labelClass}>
              Details
            </label>
            <Textarea
              id={`${ids}-details`}
              value={draft.details}
              onChange={(event) => setDraft({ ...draft, details: event.target.value })}
              placeholder="Expand the idea when inspiration returns"
              rows={6}
              className="min-h-36 field-sizing-content"
            />
          </div>
        </div>

        {/* Its metadata, boxed like a form, under a line. */}
        <div className="space-y-4 border-t border-line pt-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${ids}-category`} className={labelClass}>
                Category
              </label>
              <Input
                id={`${ids}-category`}
                value={draft.category}
                onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                placeholder="e.g. engineering, business"
                list={`${ids}-categories`}
              />
              <datalist id={`${ids}-categories`}>
                {categories.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </div>
            <div>
              {/* The picker names itself ("Folder: Kitchen"): no label to point at it. */}
              <span className={labelClass}>Folder</span>
              <FolderPicker
                value={draft.collectionId}
                onChange={(collectionId) => setDraft({ ...draft, collectionId })}
                folders={folders}
                onCreate={newFolder}
                className="w-full"
              />
            </div>
          </div>
          <div>
            <span className={labelClass}>Tags</span>
            <TagInput
              tags={draft.tags}
              onChange={(tags) => setDraft({ ...draft, tags })}
              draftKey={`ideas.idea.${idea.id}.tag`}
            />
          </div>
          <div>
            {/* Unlike the fields above, the status doesn't wait for Save — the caption says so. */}
            <div className="mb-1 flex items-baseline gap-2">
              <span className="text-xs font-medium text-ink-soft">Status</span>
              <span className="text-xs text-ink-faint">changes right away</span>
            </div>
            <SegmentedControl
              options={statusOptions}
              value={idea.status}
              accent="var(--color-ideas)"
              aria-label="Status"
              onChange={(status) => void changeStatus(status)}
            />
          </div>
        </div>

        <p className="text-xs text-ink-faint">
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
