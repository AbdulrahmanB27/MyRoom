import { Archive, Check, FolderKanban, Plus, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, Card, EmptyState, Input, SectionHeader, Tag } from '@/design/components'
import { TaskList } from '../components/TaskList'
import { useCapturedAt, useTasksList, useTasksService } from '../hooks/useTasks'

function ProjectsIndex() {
  const service = useTasksService()
  const base = useModuleBasePath('tasks')
  const [title, setTitle, clearTitle] = useDraftState('tasks.new-project', '')
  const [version, setVersion] = useState(0)
  const capturedAt = useCapturedAt()
  const summaries = useAsyncValue(() => service.projectSummaries(), [service, version, capturedAt])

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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(summaries ?? []).map(({ project, openCount, doneCount }) => (
            <Link key={project.id} to={`${base}/projects/${project.id}`}>
              <Card interactive className="flex items-center gap-3 p-4">
                <FolderKanban className="size-5 shrink-0" style={{ color: 'var(--color-tasks)' }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{project.title}</span>
                  <span className="block text-xs text-ink-soft">
                    {openCount} open · {doneCount} done
                  </span>
                </span>
                {project.status === 'completed' && <Tag accent="var(--color-habits)">Completed</Tag>}
              </Card>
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
  const [version, setVersion] = useState(0)
  const refreshProject = () => setVersion((v) => v + 1)
  const project = useAsyncValue(() => service.getProject(projectId), [service, projectId, version])
  const open = useTasksList({ view: 'all', projectId, sort: 'priority' })
  const done = useTasksList({ view: 'completed', projectId, sort: 'updated' })
  const [showDone, setShowDone] = useState(false)

  if (project === undefined) return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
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
      <SectionHeader
        title={project.title}
        description={project.status === 'completed' ? 'Completed project' : `${open.tasks?.length ?? 0} open tasks`}
        actions={
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await service.updateProject(project.id, {
                  status: project.status === 'completed' ? 'active' : 'completed',
                })
                refreshProject()
              }}
            >
              {project.status === 'completed' ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
              {project.status === 'completed' ? 'Reactivate' : 'Mark completed'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await service.archiveProject(project.id)
                refreshProject()
              }}
            >
              <Archive className="size-4" /> Archive
            </Button>
            <Link to={`${base}/projects`} className="text-xs text-ink-soft underline underline-offset-4 hover:text-ink">
              All projects
            </Link>
          </>
        }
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
