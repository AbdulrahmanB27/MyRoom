import { Check, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, Input, Select } from '@/design/components'
import { comboAria, useShortcut } from '@/design/keyboard'
import { useTasksRevision, useTasksService } from '../hooks/useTasks'
import { PRIORITY_LABELS, type TaskPriority } from '../schema'
import type { TaskWhen } from '../services/tasks.service'

const listNames: Record<TaskWhen, string> = { today: 'Today', later: 'Later' }

/** Add a task in seconds: title, optional priority and project. Lands on `when`; nothing navigates. */
export function QuickAddTask({ when, onCaptured }: { when: TaskWhen; onCaptured: () => void }) {
  const service = useTasksService()
  // Typed and not added yet: kept if you leave.
  const [title, setTitle, clearTitle] = useDraftState('tasks.quick-add', '')
  const [priority, setPriority] = useState<TaskPriority>(3)
  const [projectId, setProjectId] = useState('')
  const [addedTo, setAddedTo] = useState<TaskWhen | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useShortcut('n', () => inputRef.current?.focus(), { label: 'New task', scope: 'view' })
  // Re-read on every route change, so a project created on the Projects tab is offered at once (and one
  // brought back by an Undo).
  const { pathname } = useLocation()
  const touched = useTasksRevision()
  const projects = useAsyncValue(() => service.listProjects(), [service, pathname, touched]) ?? []

  async function capture() {
    if (!title.trim()) return
    // Cleared at once: the next task is often typed before this one is stored.
    clearTitle()
    await service.captureTask({ title, priority, projectId: projectId || undefined, when }).catch((error: unknown) => {
      setTitle((current) => (current.trim() ? current : title))
      throw error
    })
    setPriority(3)
    setAddedTo(when)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setAddedTo(null), 1500)
    onCaptured()
  }

  // One row at every width: on a phone the button is its icon (Enter adds too) and a long project name is cut short.
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void capture()
      }}
    >
      <Input
        ref={inputRef}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={when === 'later' ? 'Add a task for later…' : 'Add a task for today…'}
        aria-label="Add a task"
        aria-keyshortcuts={comboAria('n')}
        autoComplete="off"
        className="min-w-0 flex-1"
      />
      <Select
        value={priority}
        onChange={(event) => setPriority(Number(event.target.value) as TaskPriority)}
        aria-label="Priority"
        className="shrink-0"
      >
        {([1, 2, 3, 4, 5] as TaskPriority[]).map((value) => (
          <option key={value} value={value}>
            {PRIORITY_LABELS[value]}
          </option>
        ))}
      </Select>
      {projects.length > 0 && (
        <Select
          value={projectId}
          onChange={(event) => setProjectId(event.target.value)}
          aria-label="Project"
          className="max-w-28 min-w-0 sm:max-w-48"
        >
          <option value="">No project</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.title}
            </option>
          ))}
        </Select>
      )}
      {/* The same width whichever it says, so the field beside it never jumps. */}
      <Button
        type="submit"
        variant="primary"
        disabled={!addedTo && !title.trim()}
        done={Boolean(addedTo)}
        className="shrink-0 max-sm:px-2.5 sm:min-w-[7.5rem]"
      >
        {addedTo ? <Check className="size-4" /> : <Plus className="size-4" />}
        <span className="sr-only sm:not-sr-only">{addedTo ? 'Added' : 'Add task'}</span>
      </Button>
      <span role="status" className="sr-only">
        {addedTo && `Added to ${listNames[addedTo]}`}
      </span>
    </form>
  )
}
