import { Check, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, Input, Select, FolderPicker } from '@/design/components'
import { cn } from '@/design/cn'
import { comboAria, useShortcut } from '@/design/keyboard'
import { useFolders, useNewFolder, useTasksService } from '../hooks/useTasks'
import { PRIORITY_LABELS, type TaskPriority } from '../schema'
import type { TaskWhen } from '../services/tasks.service'

const listNames: Record<TaskWhen, string> = { today: 'Today', later: 'Later' }

/**
 * Add a task in seconds: title, optional priority and folder ('#Folder name' in the title works too). Lands
 * on `when`, in `folderId` when on a folder's page; nothing navigates.
 */
export function QuickAddTask({ when, folderId, onCaptured }: {
  when: TaskWhen
  folderId?: string
  onCaptured: () => void
}) {
  const service = useTasksService()
  const newFolder = useNewFolder()
  // Typed and not added yet: kept if you leave.
  const [title, setTitle, clearTitle] = useDraftState('tasks.quick-add', '')
  const [priority, setPriority] = useState<TaskPriority>(3)
  const [projectId, setProjectId] = useState(folderId ?? '')
  // A folder's page picks its folder; leaving it goes back to none.
  const [shownFolder, setShownFolder] = useState(folderId)
  if (shownFolder !== folderId) {
    setShownFolder(folderId)
    setProjectId(folderId ?? '')
  }
  const [addedTo, setAddedTo] = useState<TaskWhen | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useShortcut('n', () => inputRef.current?.focus(), { label: 'New task', scope: 'view' })
  // Re-read on every change of the folders (touchTasks), so one made anywhere is offered at once.
  const folders = (useFolders() ?? []).map((folder) => ({ id: folder.id, name: folder.title, color: folder.color }))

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

  // One row from sm up. On a phone the field and its button keep the first row (the button is its icon there;
  // Enter adds too) and, when there are folders, the two menus share a second row — three menus beside the
  // field would leave it a few letters wide.
  const twoRows = folders.length > 0
  return (
    <form
      className={cn('flex items-center gap-2', twoRows && 'max-sm:flex-wrap')}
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
      <div className={cn('flex shrink-0 gap-2', twoRows && 'max-sm:order-last max-sm:grid max-sm:basis-full max-sm:grid-cols-2')}>
        <Select
          value={priority}
          onChange={(event) => setPriority(Number(event.target.value) as TaskPriority)}
          aria-label="Priority"
          className="w-full sm:w-auto"
        >
          {([1, 2, 3, 4, 5] as TaskPriority[]).map((value) => (
            <option key={value} value={value}>
              {PRIORITY_LABELS[value]}
            </option>
          ))}
        </Select>
        {twoRows && (
          <FolderPicker
            value={projectId}
            onChange={setProjectId}
            folders={folders}
            onCreate={newFolder}
            className="w-full sm:w-40"
          />
        )}
      </div>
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
