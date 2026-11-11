import { ArrowUpRight, FolderPlus, Folders, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { hasDraft } from '@/core/drafts/draftStore'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import {
  Button,
  DetailToolbar,
  EmptyState,
  FolderGroup,
  IconButton,
  LoadingState,
  FolderEditor,
  FolderMark,
  folderColor,
} from '@/design/components'
import { useDeleteFolder } from '../components/DeleteFolder'
import { IdeaList } from '../components/IdeaList'
import { ideasChanged, useFolders, useIdeasList, useIdeasRevision, useIdeasService } from '../hooks/useIdeas'
import { nextFolderColor } from '../services/ideas.service'
import { FOLDER_COLORS, type IdeaCollection } from '../schema'
import { useIdeasOutletContext } from './IdeasLayout'

const NEW_FOLDER_DRAFT = 'ideas.new-folder'

/** The Folders tab: every folder as a group of its open ideas, with its name, colour and delete at hand. */
function FoldersIndex() {
  const service = useIdeasService()
  const base = useModuleBasePath('ideas')
  const navigate = useNavigate()
  const folders = useFolders()
  const { ideas, refresh } = useIdeasList({ view: 'all' })
  // A name half-typed last time opens the field again.
  const [creating, setCreating] = useState(() => hasDraft(NEW_FOLDER_DRAFT))
  const [editing, setEditing] = useState<string | null>(null)
  const [askDelete, deleteDialog] = useDeleteFolder(refresh)

  if (folders === undefined || ideas === undefined) return <LoadingState />

  const newFolder = (
    <Button size="sm" onClick={() => setCreating(true)} aria-expanded={creating}>
      <FolderPlus className="size-4" /> New folder
    </Button>
  )
  return (
    <div className="space-y-4">
      {folders.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">
            {folders.length} {folders.length === 1 ? 'folder' : 'folders'}
          </p>
          {!creating && newFolder}
        </div>
      )}
      {creating && (
        <FolderEditor
          colors={FOLDER_COLORS}
          draftKey={NEW_FOLDER_DRAFT}
          color={nextFolderColor(folders.map((folder) => folder.color))}
          submitLabel="Create"
          onSubmit={async (name, color) => {
            await service.createCollection(name, color)
            ideasChanged()
            setCreating(false)
          }}
          onCancel={() => setCreating(false)}
        />
      )}
      {folders.length === 0 && !creating ? (
        <EmptyState
          icon={Folders}
          accent="var(--color-ideas)"
          title="No folders yet"
          description="Folders keep related ideas together — a project, a hobby, a someday. Any list can show its ideas in them."
          action={newFolder}
        />
      ) : (
        <div className="space-y-2">
          {folders.map((folder) => {
            const own = ideas.filter((idea) => idea.collectionId === folder.id)
            if (editing === folder.id) {
              return (
                <FolderEditor
                  colors={FOLDER_COLORS}
                  key={folder.id}
                  draftKey={`ideas.folder-name.${folder.id}`}
                  name={folder.name}
                  color={folder.color}
                  submitLabel="Save"
                  onSubmit={async (name, color) => {
                    await service.updateCollection(folder.id, { name, color })
                    ideasChanged()
                    setEditing(null)
                  }}
                  onCancel={() => setEditing(null)}
                />
              )
            }
            return (
              <FolderGroup
                key={folder.id}
                name={folder.name}
                color={folderColor(folder.color)}
                count={own.length}
                storageKey={`ideas.folder.folders.${folder.id}`}
                actions={
                  <>
                    <IconButton
                      size="sm"
                      label="Open the folder — its completed ideas too"
                      aria-label={`Open ${folder.name}`}
                      onClick={() => navigate(`${base}/collections/${folder.id}`)}
                    >
                      <ArrowUpRight className="size-4" />
                    </IconButton>
                    <IconButton
                      size="sm"
                      label="Rename or recolour"
                      aria-label={`Rename or recolour ${folder.name}`}
                      onClick={() => setEditing(folder.id)}
                    >
                      <Pencil className="size-4" />
                    </IconButton>
                    <IconButton
                      size="sm"
                      tone="danger"
                      label="Delete the folder — asks about its ideas"
                      aria-label={`Delete ${folder.name}`}
                      tipAlign="end"
                      onClick={() => void askDelete({ id: folder.id, name: folder.name })}
                    >
                      <Trash2 className="size-4" />
                    </IconButton>
                  </>
                }
              >
                <div className="pt-1 pb-3">
                  {own.length > 0 ? (
                    <IdeaList ideas={own} onChanged={refresh} showStatus inFolder emptyTitle="" emptyDescription="" />
                  ) : (
                    <p className="px-2 py-1 text-sm text-ink-faint">Nothing open in here.</p>
                  )}
                </div>
              </FolderGroup>
            )
          })}
        </div>
      )}
      {deleteDialog}
    </div>
  )
}

/** One folder's page: its open ideas, its completed ones a click away, and the folder itself to rename or delete. */
function FolderPage({ collectionId }: { collectionId: string }) {
  const service = useIdeasService()
  const base = useModuleBasePath('ideas')
  const navigate = useNavigate()
  const touched = useIdeasRevision()
  const { capturedAt } = useIdeasOutletContext()
  // In place: a rename must not blink the page to Loading.
  const folder = useAsyncValue(
    () => service.getCollection(collectionId).then((found) => found ?? null),
    [service, collectionId, touched],
    { keepPrevious: true },
  )
  const open = useIdeasList({ view: 'all', collectionId })
  const done = useIdeasList({ view: 'completed', collectionId, sort: 'updated' })
  const [showDone, setShowDone] = useState(false)
  const [editing, setEditing] = useState(() => hasDraft(`ideas.folder-name.${collectionId}`))
  const [askDelete, deleteDialog] = useDeleteFolder(() => navigate(`${base}/collections`))

  // A capture made on this page lands in this folder: show it.
  const refreshOpen = open.refresh
  useEffect(() => {
    if (capturedAt > 0) refreshOpen()
  }, [capturedAt, refreshOpen])

  if (folder === undefined) return <LoadingState />
  if (folder === null) {
    return (
      <div className="space-y-4 py-10 text-center text-sm text-ink-soft">
        <p>This folder doesn't exist (anymore).</p>
        <Link to={`${base}/collections`} className="underline underline-offset-4">
          All folders
        </Link>
      </div>
    )
  }

  const count = open.ideas?.length ?? 0
  return (
    <div className="space-y-4">
      <DetailToolbar
        backTo={`${base}/collections`}
        backLabel="Folders"
        actions={
          <>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Rename or recolour"
              data-tip="Rename or recolour"
              aria-expanded={editing}
              onClick={() => setEditing(true)}
            >
              <Pencil className="size-4" /> <span className="hidden sm:inline">Edit</span>
            </Button>
            <IconButton
              tone="danger"
              label="Delete the folder — asks about its ideas"
              aria-label="Delete folder"
              tipAlign="end"
              onClick={() => void askDelete({ id: folder.id, name: folder.name })}
            >
              <Trash2 className="size-4" />
            </IconButton>
          </>
        }
      />
      {editing ? (
        <FolderEditor
          colors={FOLDER_COLORS}
          draftKey={`ideas.folder-name.${folder.id}`}
          name={folder.name}
          color={folder.color}
          submitLabel="Save"
          onSubmit={async (name, color) => {
            await service.updateCollection(folder.id, { name, color })
            ideasChanged()
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <FolderHeading folder={folder} count={count} />
      )}
      <IdeaList
        ideas={open.ideas}
        onChanged={open.refresh}
        showStatus
        inFolder
        emptyTitle="Nothing open here"
        emptyDescription="Capture an idea above — it lands in this folder — or move one here from its ⋯ menu."
      />
      {(done.ideas?.length ?? 0) > 0 && (
        <div className="space-y-3">
          <Button size="sm" variant="ghost" aria-expanded={showDone} onClick={() => setShowDone((v) => !v)}>
            {showDone ? 'Hide completed' : `Completed (${done.ideas!.length})`}
          </Button>
          {showDone && (
            <IdeaList ideas={done.ideas} onChanged={done.refresh} inFolder emptyTitle="" emptyDescription="" />
          )}
        </div>
      )}
      {deleteDialog}
    </div>
  )
}

/** The folder's name with its colour, and what it holds. */
function FolderHeading({ folder, count }: { folder: IdeaCollection; count: number }) {
  return (
    <div className="min-w-0">
      <h2 className="flex min-w-0 items-center gap-2 text-base font-semibold">
        <FolderMark color={folder.color} />
        <span className="min-w-0 truncate">{folder.name}</span>
      </h2>
      <p className="mt-0.5 text-xs text-ink-soft">{count} open</p>
    </div>
  )
}

/** Folders keep the old 'collections' route, so links and the "Opens on" setting keep working. */
export function IdeasCollectionsView() {
  const { collectionId } = useParams()
  // Keyed, so another folder never shows the last one's ideas while its own load.
  return collectionId ? <FolderPage key={collectionId} collectionId={collectionId} /> : <FoldersIndex />
}
