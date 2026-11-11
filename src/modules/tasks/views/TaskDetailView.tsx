import { Archive, ArchiveRestore, Check, Trash2 } from 'lucide-react'
import { useId, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { LinkedItemsPanel } from '@/core/links/LinkedItemsPanel'
import { celebrate } from '@/core/settings/celebrations'
import { todayKey } from '@/core/utils/dates'
import { formatDate } from '@/core/utils/formatDate'
import { useDraftedForm } from '@/core/drafts/useDraft'
import {
  Button,
  DateField,
  DetailToolbar,
  DraftNotice,
  IconButton,
  LoadingState,
  Panel,
  SegmentedControl,
  Select,
  TagInput,
  Textarea,
  TitleField,
  type SegmentedOption,
  FolderPicker,
} from '@/design/components'
import { useUnsavedEscape } from '@/design/keyboard'
import { confirmDeleteTask } from '../components/menu'
import { touchTasks, useFolders, useNewFolder, useTasksService } from '../hooks/useTasks'
import { PRIORITY_LABELS, type TaskPriority } from '../schema'
import { whenOf } from '../services/tasks.service'

type Place = ReturnType<typeof whenOf>

const placeOptions: SegmentedOption<Place>[] = [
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
  const newFolder = useNewFolder()

  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  // A refresh keeps the form mounted, so Ctrl+S leaves you in the field you were typing in.
  const task = useAsyncValue(
    () => service.getTask(taskId).then((found) => found ?? null),
    [service, taskId, version],
    { keepPrevious: true },
  )
  const folders = (useFolders() ?? []).map((folder) => ({ id: folder.id, name: folder.title, color: folder.color }))
  const ids = useId()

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
  const descriptionRef = useRef<HTMLTextAreaElement>(null)
  const statusRef = useRef<HTMLDivElement>(null)
  // A move is a save and one or two writes: a second press while it runs would race it.
  const moving = useRef(false)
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
  if (task === undefined || (task && !draft)) return <LoadingState />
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

  // Delete is its own action, archived or not: asked once, then back to the lists.
  async function remove() {
    if (!(await confirmDeleteTask(task!.title))) return
    discard()
    await service.deleteTask(shownId)
    touchTasks()
    navigate(base)
  }

  async function moveTo(target: Place) {
    if (target === place || moving.current) return
    moving.current = true
    try {
      // Unsaved edits go first: a date typed just now counts for the move, and the re-read keeps it.
      // A blank title can't be saved — the move still happens, the edit waits for its title.
      await persist()
      if (target === 'today') await service.moveToToday(shownId)
      else if (target === 'later') await service.moveToLater(shownId)
      else {
        await service.setStatus(shownId, 'completed')
        // From the Done segment (the status control's last).
        celebrate(statusRef.current?.querySelector('[role=radio]:last-child'))
      }
    } finally {
      moving.current = false
    }
    refresh()
  }

  return (
    <div className="space-y-6">
      <DetailToolbar
        backTo={base}
        backLabel="Tasks"
        actions={
          <>
            {task.archived ? (
              <Button
                size="sm"
                variant="ghost"
                aria-label="Restore"
                data-tip="Back onto the lists"
                data-tip-align="end"
                onClick={async () => {
                  await service.restoreTask(task.id)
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
                onClick={async () => {
                  await service.archiveTask(task.id)
                  refresh()
                }}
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

      <Panel className="space-y-4">
        <TitleField
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          onEnter={() => descriptionRef.current?.focus()}
          placeholder="What needs doing?"
          aria-label="Task title"
        />
        <Textarea
          ref={descriptionRef}
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          placeholder="Description — context, links, next physical action"
          aria-label="Description"
          rows={4}
        />
        <div ref={statusRef}>
          <span className="mb-1 block text-xs font-medium text-ink-soft">Status</span>
          <SegmentedControl
            options={placeOptions}
            value={place}
            onChange={(target) => void moveTo(target)}
            accent="var(--color-tasks)"
            aria-label="Status"
            fill
          />
        </div>
        {/* Sized by the room it has, not the screen: three across on a wide page, and in a room overlay
            priority and folder side by side with the date the full width under them — its "Tue, Nov 10,
            2026" never clipped to a third. */}
        <div className="@container">
          <div className="grid grid-cols-1 gap-4 @md:grid-cols-2 @2xl:grid-cols-3">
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
            <div className="text-sm">
              {/* The picker names itself ("Folder: Home"): no label to point at it. */}
              <span className="mb-1 block text-xs font-medium text-ink-soft">Folder</span>
              <FolderPicker
                value={draft.projectId}
                onChange={(projectId) => setDraft({ ...draft, projectId })}
                folders={folders}
                onCreate={newFolder}
                className="w-full"
              />
            </div>
            <div className="text-sm @md:col-span-2 @2xl:col-span-1">
              <label htmlFor={`${ids}-date`} className="mb-1 block text-xs font-medium text-ink-soft">
                Date
              </label>
              <DateField
                id={`${ids}-date`}
                value={draft.dueDate}
                onChange={(dueDate) => setDraft({ ...draft, dueDate })}
                clearable
                placeholder="No date"
                accent="var(--color-tasks)"
              />
              <span className="mt-1 block text-xs text-ink-faint">
                A Later task comes back to Today on this day. Past dates show as overdue.
              </span>
            </div>
          </div>
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium text-ink-soft">Tags</span>
          <TagInput
            tags={draft.tags}
            onChange={(tags) => setDraft({ ...draft, tags })}
            draftKey={`tasks.task.${task.id}.tag`}
          />
        </div>
        <p className="text-xs text-ink-faint">
          Captured {formatDate(task.createdAt)} · Updated {formatDate(task.updatedAt)}
          {task.completedAt && ` · Completed ${formatDate(task.completedAt)}`}
        </p>
      </Panel>
      <LinkedItemsPanel module="tasks" type="task" id={task.id} />
    </div>
  )
}
