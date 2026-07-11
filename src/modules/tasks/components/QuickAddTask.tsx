import { Check, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { Button, Input, Select } from '@/design/components'
import { useTasksService } from '../hooks/useTasks'
import { PRIORITY_LABELS, type TaskPriority } from '../schema'

/** Capture a task in seconds: title, optional priority and project. */
export function QuickAddTask({ onCaptured }: { onCaptured: () => void }) {
  const service = useTasksService()
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState<TaskPriority>(3)
  const [projectId, setProjectId] = useState('')
  const [flash, setFlash] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)
  const projects = useAsyncValue(() => service.listProjects(), [service]) ?? []

  async function capture() {
    if (!title.trim()) return
    await service.captureTask({ title, priority, projectId: projectId || undefined })
    setTitle('')
    setPriority(3)
    setFlash(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setFlash(false), 1500)
    onCaptured()
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void capture()
      }}
    >
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Capture a task — focus next"
        aria-label="Capture a task"
        autoComplete="off"
        className="min-w-48 flex-1"
      />
      <Select
        value={priority}
        onChange={(event) => setPriority(Number(event.target.value) as TaskPriority)}
        aria-label="Priority"
      >
        {([1, 2, 3, 4, 5] as TaskPriority[]).map((value) => (
          <option key={value} value={value}>
            {PRIORITY_LABELS[value]}
          </option>
        ))}
      </Select>
      {projects.length > 0 && (
        <Select value={projectId} onChange={(event) => setProjectId(event.target.value)} aria-label="Project">
          <option value="">No project</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.title}
            </option>
          ))}
        </Select>
      )}
      <Button type="submit" variant="primary" disabled={!title.trim()} className="shrink-0">
        {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
        {flash ? 'Captured' : 'Add task'}
      </Button>
    </form>
  )
}
