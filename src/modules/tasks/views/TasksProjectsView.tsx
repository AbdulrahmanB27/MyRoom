import { Archive, Check, FolderKanban, Plus, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, DetailToolbar, EmptyState, Input, LoadingState, SectionHeader, Tag } from '@/design/components'
import { TaskList } from '../components/TaskList'
import { showToast } from '@/design/toasts'
import { touchTasks, useCapturedAt, useTasksList, useTasksRevision, useTasksService } from '../hooks/useTasks'

function ProjectsIndex() {
  const service = useTasksService()
  const base = useModuleBasePath('tasks')
  const [title, setTitle, clearTitle] = useDraftState('tasks.new-project', '')
  const [version, setVersion] = useState(0)
  const capturedAt = useCapturedAt()
  const touched = useTasksRevision()
  // Re-read in place: a new project must not blink the others out.
  const summaries = useAsyncValue(() => service.projectSummaries(), [service, version, capturedAt, touched], {
    keepPrevious: true,
  })

  async function create() {
    if (!title.trim()) return
    clearTitle()
    await service.createProject(title).catch((error: unknown) => {
      setTitle((current) => (current.trim() ? current : title))
      throw error
    })
    setVersion((v) => v + 1)
  }

  return (
    <div className="space-y-4">
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void create()
        }}
      >
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="New project name"
          aria-label="New project name"
        />
        <Button type="submit" disabled={!title.trim()} className="shrink-0">
          <Plus className="size-4" /> Create
        </Button>
      </form>
      {summaries !== undefined && summaries.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          accent="var(--color-tasks)"
          title="No projects yet"
          description="Projects group related tasks without turning this into project management."
        />
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(summaries ?? []).map(({ project, openCount, doneCount }) => (
            <Link
              key={project.id}
              to={`${base}/projects/${project.id}`}
              // The list row every module shares: flat, the edge darkening under the pointer.
              className="flex items-center gap-3 rounded-panel border border-line bg-surface px-4 py-3 transition-colors duration-150 hover:border-line-strong"
            >
              <FolderKanban className="size-4 shrink-0" style={{ color: 'var(--color-tasks)' }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{project.title}</span>
                <span className="block text-xs text-ink-faint">
                  {openCount} open · {doneCount} done
                </span>
              </span>
              {project.status === 'completed' && <Tag accent="var(--color-success)">Completed</Tag>}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function ProjectDetail({ projectId }: { projectId: string }) {
  const service = useTasksService()
  const base = useModuleBasePath('tasks')
  const navigate = useNavigate()
  const [version, setVersion] = useState(0)
  const refreshProject = () => setVersion((v) => v + 1)
  // In place: marking it completed must not blink the page to Loading.
  const project = useAsyncValue(() => service.getProject(projectId), [service, projectId, version], {
    keepPrevious: true,
  })
  const open = useTasksList({ view: 'all', projectId, sort: 'priority' })
  const done = useTasksList({ view: 'completed', projectId, sort: 'updated' })
  const [showDone, setShowDone] = useState(false)

  if (project === undefined) return <LoadingState />
  if (!project) {
    return (
      <div className="space-y-4 py-10 text-center text-sm text-ink-soft">
        <p>This project doesn't exist (anymore).</p>
        <Link to={`${base}/projects`} className="underline underline-offset-4">
          All projects
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <DetailToolbar
        backTo={`${base}/projects`}
        backLabel="Projects"
        actions={
          <>
            <Button
              size="sm"
              variant="ghost"
              aria-label={project.status === 'completed' ? 'Reactivate' : 'Mark completed'}
              data-tip={project.status === 'completed' ? 'Back to an active project' : 'Done with this project'}
              data-tip-align="end"
              onClick={async () => {
                await service.updateProject(project.id, {
                  status: project.status === 'completed' ? 'active' : 'completed',
                })
                refreshProject()
              }}
            >
              {project.status === 'completed' ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
              <span className="hidden sm:inline">{project.status === 'completed' ? 'Reactivate' : 'Mark completed'}</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Archive"
              data-tip="Off the project list, never deleted"
              data-tip-align="end"
              onClick={async () => {
                await service.archiveProject(project.id)
                // Off the list it came from, so back there — with the way back.
                navigate(`${base}/projects`)
                showToast({
                  message: `Archived “${project.title}”`,
                  action: { label: 'Undo', run: () => void service.restoreProject(project.id).then(touchTasks) },
                })
              }}
            >
              <Archive className="size-4" /> <span className="hidden sm:inline">Archive</span>
            </Button>
          </>
        }
      />
      <SectionHeader
        title={project.title}
        description={project.status === 'completed' ? 'Completed project' : `${open.tasks?.length ?? 0} open tasks`}
      />
      <TaskList
        tasks={open.tasks}
        onChanged={open.refresh}
        showLater
        emptyTitle="Nothing open here"
        emptyDescription="Assign tasks to this project from their detail view, or add one above with the project selected."
      />
      {(done.tasks?.length ?? 0) > 0 && (
        <div className="space-y-3">
          <Button size="sm" variant="ghost" onClick={() => setShowDone((v) => !v)}>
            {showDone ? 'Hide completed' : `Completed (${done.tasks!.length})`}
          </Button>
          {showDone && (
            <TaskList tasks={done.tasks} onChanged={done.refresh} emptyTitle="" emptyDescription="" />
          )}
        </div>
      )}
    </div>
  )
}

export function TasksProjectsView() {
  const { projectId } = useParams()
  return projectId ? <ProjectDetail projectId={projectId} /> : <ProjectsIndex />
}
