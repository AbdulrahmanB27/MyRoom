import { Archive, ArchiveRestore, ArrowLeft, Check } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { celebrate } from '@/core/settings/celebrations'
import { todayKey } from '@/core/utils/dates'
import { formatDate } from '@/core/utils/formatDate'
import { useDraftedForm } from '@/core/drafts/useDraft'
import { Button, DraftNotice, Input, Panel, Select, TagInput, Textarea } from '@/design/components'
import { cn } from '@/design/cn'
import { useUnsavedEscape } from '@/design/keyboard'
import { useTasksService } from '../hooks/useTasks'
import { PRIORITY_LABELS, type TaskPriority } from '../schema'
import { whenOf } from '../services/tasks.service'

type Place = ReturnType<typeof whenOf>

const placeOptions: { value: Place; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'later', label: 'Later' },
  { value: 'done', label: 'Done' },
]

interface Draft {
  title: string
  description: string
  priority: TaskPriority
  dueDate: string
  projectId: string
  tags: string[]
}

/** Structured editing after quick capture. */
export function TaskDetailView() {
  const { taskId = '' } = useParams()
  const navigate = useNavigate()
  const base = useModuleBasePath('tasks')
  const service = useTasksService()

  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  // A refresh keeps the form mounted, so Ctrl+S leaves you in the field you were typing in.
  const task = useAsyncValue(
    () => service.getTask(taskId).then((found) => found ?? null),
    [service, taskId, version],
    { keepPrevious: true },
  )
  const projects = useAsyncValue(() => service.listProjects(), [service]) ?? []

  // The stored task in the form's shape; unsaved edits stay a draft if you leave.
  const stored = useMemo<Draft | null>(
    () =>
      task
        ? {
            title: task.title,
            description: task.description,
            priority: task.priority,
            dueDate: task.dueDate ?? '',
            projectId: task.projectId ?? '',
            tags: task.tags,
          }
        : null,
    [task],
  )
  const { draft, setDraft, dirty, restored, discard, save: saveDraft } = useDraftedForm('tasks.task', task?.id, stored)
  const [saved, setSaved] = useState(false)
  // A task needs its title: until it has one, the edit waits as a draft.
  const savable = dirty && Boolean(draft?.title.trim())

  async function persist() {
    if (!task || !savable) return
    await saveDraft((value) =>
      service.updateTask(task.id, {
        title: value.title,
        description: value.description,
        priority: value.priority,
        dueDate: value.dueDate || undefined,
        projectId: value.projectId || undefined,
        tags: value.tags,
      }),
    )
  }

  async function save() {
    if (!savable) return
    await persist()
    refresh()
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  // Esc goes back to the list like the link does — an unsaved edit stays as a draft; Ctrl+S saves.
  useUnsavedEscape({ dirty, kept: true, onLeave: () => navigate(base), onSave: () => void save() })

  // Loading — and for the moment between the record arriving and its form filling in.
  if (task === undefined || (task && !draft)) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }
  if (task === null || !draft) {
    return (
      <div className="space-y-4 py-10 text-center text-sm text-ink-soft">
        <p>This task does not exist (anymore).</p>
        <Link to={base} className="underline underline-offset-4">
          Back to Tasks
        </Link>
      </div>
    )
  }

  const place = whenOf(task, todayKey())
  const shownId = task.id

  async function moveTo(target: Place, control: HTMLElement) {
    if (target === place) return
    // Unsaved edits go first: a date typed just now counts for the move, and the re-read keeps it.
    // A blank title can't be saved — the move still happens, the edit waits for its title.
    await persist()
    if (target === 'today') await service.moveToToday(shownId)
    else if (target === 'later') await service.moveToLater(shownId)
    else {
      await service.setStatus(shownId, 'completed')
      celebrate(control)
    }
    refresh()
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={base}
          className="flex items-center gap-1.5 text-sm text-ink-soft transition-colors duration-150 hover:text-ink"
        >
          <ArrowLeft className="size-4" /> Tasks
        </Link>
        <div className="relative flex items-center gap-2">
          {task.archived ? (
            <Button
              size="sm"
              variant="ghost"
              data-tip="Back onto the lists"
              data-tip-align="end"
              onClick={async () => {
                await service.restoreTask(task.id)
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
                await service.archiveTask(task.id)
                refresh()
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
        <Input
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          aria-label="Task title"
          className="text-base font-semibold"
        />
        <Textarea
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          placeholder="Description — context, links, next physical action"
          aria-label="Description"
          rows={4}
        />
        <div>
          <span className="mb-1 block text-xs font-medium text-ink-soft">Status</span>
          <div className="flex gap-1 rounded-control border border-line bg-surface-2/50 p-1">
            {placeOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={place === option.value}
                onClick={(event) => void moveTo(option.value, event.currentTarget)}
                className={cn(
                  'flex-1 rounded-[7px] px-3 py-1.5 text-sm transition-colors duration-150',
                  place === option.value
                    ? 'bg-surface font-medium text-ink shadow-soft'
                    : 'text-ink-soft hover:text-ink',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-ink-soft">Priority</span>
            <Select
              value={draft.priority}
              onChange={(event) => setDraft({ ...draft, priority: Number(event.target.value) as TaskPriority })}
              aria-label="Priority"
              className="w-full"
            >
              {([1, 2, 3, 4, 5] as TaskPriority[]).map((value) => (
                <option key={value} value={value}>
                  {value} · {PRIORITY_LABELS[value]}
                </option>
              ))}
            </Select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-ink-soft">Date</span>
            <Input
              type="date"
              value={draft.dueDate}
              onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
              aria-label="Date"
            />
            <span className="mt-1 block text-xs text-ink-soft/70">
              A Later task comes back to Today on this day. Past dates show as overdue.
            </span>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-ink-soft">Project</span>
            <Select
              value={draft.projectId}
              onChange={(event) => setDraft({ ...draft, projectId: event.target.value })}
              aria-label="Project"
              className="w-full"
            >
              <option value="">No project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium text-ink-soft">Tags</span>
          <TagInput
            tags={draft.tags}
            onChange={(tags) => setDraft({ ...draft, tags })}
            draftKey={`tasks.task.${task.id}.tag`}
          />
        </div>
        <p className="text-xs text-ink-soft/70">
          Captured {formatDate(task.createdAt)} · Updated {formatDate(task.updatedAt)}
          {task.completedAt && ` · Completed ${formatDate(task.completedAt)}`}
        </p>
      </Panel>
      <LinkedItemsPanel module="tasks" type="task" id={task.id} />
    </div>
  )
}
