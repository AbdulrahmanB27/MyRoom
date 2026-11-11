import { ArchiveRestore, ArrowUpRight, FolderPlus, Folders, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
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
import { TaskList } from '../components/TaskList'
import { touchTasks, useFolders, useTasksList, useTasksRevision, useTasksService } from '../hooks/useTasks'
import { nextFolderColor } from '../services/tasks.service'
import { FOLDER_COLORS, type Project } from '../schema'

const NEW_FOLDER_DRAFT = 'tasks.new-folder'

/** The Folders tab: every folder as a group of its open tasks, with its name, colour and delete at hand. */
function FoldersIndex() {
  const service = useTasksService()
  const base = useModuleBasePath('tasks')
  const navigate = useNavigate()
  const folders = useFolders()
  const { tasks, refresh } = useTasksList({ view: 'all', sort: 'priority' })
  // A name half-typed last time opens the field again.
  const [creating, setCreating] = useState(() => hasDraft(NEW_FOLDER_DRAFT))
  const [editing, setEditing] = useState<string | null>(null)
  const [askDelete, deleteDialog] = useDeleteFolder(refresh)

  if (folders === undefined || tasks === undefined) return <LoadingState />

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
            await service.createProject(name, color)
            touchTasks()
            setCreating(false)
          }}
          onCancel={() => setCreating(false)}
        />
      )}
      {folders.length === 0 && !creating ? (
        <EmptyState
          icon={Folders}
          accent="var(--color-tasks)"
          title="No folders yet"
          description="Folders keep related tasks together — work, home, a trip. Any list can show its tasks in them."
          action={newFolder}
        />
      ) : (
        <div className="space-y-2">
          {folders.map((folder) => {
            const own = tasks.filter((task) => task.projectId === folder.id)
            if (editing === folder.id) {
              return (
                <FolderEditor
                  colors={FOLDER_COLORS}
                  key={folder.id}
                  draftKey={`tasks.folder-name.${folder.id}`}
                  name={folder.title}
                  color={folder.color}
                  submitLabel="Save"
                  onSubmit={async (title, color) => {
                    await service.updateProject(folder.id, { title, color })
                    touchTasks()
                    setEditing(null)
                  }}
                  onCancel={() => setEditing(null)}
                />
              )
            }
            return (
              <FolderGroup
                key={folder.id}
                name={folder.title}
                color={folderColor(folder.color)}
                count={own.length}
                storageKey={`tasks.folder.folders.${folder.id}`}
                actions={
                  <>
                    <IconButton
                      size="sm"
                      label="Open the folder — its done tasks too"
                      aria-label={`Open ${folder.title}`}
                      onClick={() => navigate(`${base}/projects/${folder.id}`)}
                    >
                      <ArrowUpRight className="size-4" />
                    </IconButton>
                    <IconButton
                      size="sm"
                      label="Rename or recolour"
                      aria-label={`Rename or recolour ${folder.title}`}
                      onClick={() => setEditing(folder.id)}
                    >
                      <Pencil className="size-4" />
                    </IconButton>
                    <IconButton
                      size="sm"
                      tone="danger"
                      label="Delete the folder — asks about its tasks"
                      aria-label={`Delete ${folder.title}`}
                      tipAlign="end"
                      onClick={() => void askDelete({ id: folder.id, name: folder.title })}
                    >
                      <Trash2 className="size-4" />
                    </IconButton>
                  </>
                }
              >
                <div className="pt-1 pb-3">
                  {own.length > 0 ? (
                    <TaskList
                      tasks={own}
                      onChanged={refresh}
                      showLater
                      inFolder
                      emptyTitle=""
                      emptyDescription=""
                    />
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

/** One folder's page: its open tasks, its done ones a click away, and the folder itself to rename or delete. */
function FolderPage({ projectId }: { projectId: string }) {
  const service = useTasksService()
  const base = useModuleBasePath('tasks')
  const navigate = useNavigate()
  const touched = useTasksRevision()
  // In place: a rename must not blink the page to Loading.
  const folder = useAsyncValue(() => service.getProject(projectId).then((found) => found ?? null), [service, projectId, touched], {
    keepPrevious: true,
  })
  const open = useTasksList({ view: 'all', projectId, sort: 'priority' })
  const done = useTasksList({ view: 'completed', projectId, sort: 'updated' })
  const [showDone, setShowDone] = useState(false)
  const [editing, setEditing] = useState(() => hasDraft(`tasks.folder-name.${projectId}`))
  const [askDelete, deleteDialog] = useDeleteFolder(() => navigate(`${base}/projects`))

  if (folder === undefined) return <LoadingState />
  if (folder === null) {
    return (
      <div className="space-y-4 py-10 text-center text-sm text-ink-soft">
        <p>This folder doesn't exist (anymore).</p>
        <Link to={`${base}/projects`} className="underline underline-offset-4">
          All folders
        </Link>
      </div>
    )
  }

  const count = open.tasks?.length ?? 0
  return (
    <div className="space-y-4">
      <DetailToolbar
        backTo={`${base}/projects`}
        backLabel="Folders"
        actions={
          <>
            {folder.archived && (
              <Button
                size="sm"
                variant="ghost"
                aria-label="Restore"
                data-tip="Back onto the folder lists"
                data-tip-align="end"
                onClick={async () => {
                  await service.restoreProject(folder.id)
                  touchTasks()
                }}
              >
                <ArchiveRestore className="size-4" /> <span className="hidden sm:inline">Restore</span>
              </Button>
            )}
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
              label="Delete the folder — asks about its tasks"
              aria-label="Delete folder"
              tipAlign="end"
              onClick={() => void askDelete({ id: folder.id, name: folder.title })}
            >
              <Trash2 className="size-4" />
            </IconButton>
          </>
        }
      />
      {editing ? (
        <FolderEditor
          colors={FOLDER_COLORS}
          draftKey={`tasks.folder-name.${folder.id}`}
          name={folder.title}
          color={folder.color}
          submitLabel="Save"
          onSubmit={async (title, color) => {
            await service.updateProject(folder.id, { title, color })
            touchTasks()
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <FolderHeading folder={folder} count={count} />
      )}
      <TaskList
        tasks={open.tasks}
        onChanged={open.refresh}
        showLater
        inFolder
        emptyTitle="Nothing open here"
        emptyDescription="Add a task above — it lands in this folder — or move one here from its ⋯ menu."
      />
      {(done.tasks?.length ?? 0) > 0 && (
        <div className="space-y-3">
          <Button size="sm" variant="ghost" aria-expanded={showDone} onClick={() => setShowDone((v) => !v)}>
            {showDone ? 'Hide done' : `Done (${done.tasks!.length})`}
          </Button>
          {showDone && (
            <TaskList tasks={done.tasks} onChanged={done.refresh} inFolder emptyTitle="" emptyDescription="" />
          )}
        </div>
      )}
      {deleteDialog}
    </div>
  )
}

/** The folder's name with its colour, and what it holds. */
function FolderHeading({ folder, count }: { folder: Project; count: number }) {
  return (
    <div className="min-w-0">
      <h2 className="flex min-w-0 items-center gap-2 text-base font-semibold">
        <FolderMark color={folder.color} />
        <span className="min-w-0 truncate">{folder.title}</span>
      </h2>
      <p className="mt-0.5 text-xs text-ink-soft">
        {folder.archived ? 'Archived — its tasks show without a folder until you restore it' : `${count} open`}
      </p>
    </div>
  )
}

/** Folders keep the old 'projects' route, so links and the "Opens on" setting keep working. */
export function TasksProjectsView() {
  const { projectId } = useParams()
  // Keyed, so another folder never shows the last one's tasks while its own load.
  return projectId ? <FolderPage key={projectId} projectId={projectId} /> : <FoldersIndex />
}
