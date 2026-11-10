import { Ellipsis, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { IconButton } from '@/design/components'
import { cn } from '@/design/cn'
import { showToast } from '@/design/toasts'
import { touchTasks, useTasksService } from '../hooks/useTasks'
import { quoted } from '../utils/quoted'
import { FolderMenu, type FolderChoice } from './FolderMenu'
import { confirmDeleteTask, focusAnchor, menuItem } from './menu'
import type { Task } from '../schema'

/**
 * A task row's "⋯": move it to a folder (or a new one), or delete it.
 * `open` is the row's, so its actions stay in view while the menu is up.
 */
export function TaskRowMenu({ task, folders, open, onOpenChange, onChanged }: {
  task: Task
  folders: FolderChoice[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged: () => void
}) {
  const service = useTasksService()
  const anchorRef = useRef<HTMLSpanElement>(null)

  async function move(folderId: string) {
    const was = task.projectId ?? ''
    await service.updateTask(task.id, { projectId: folderId || undefined })
    onChanged()
    const name = folders.find((folder) => folder.id === folderId)?.name
    showToast({
      message: name ? `Moved ${quoted(task.title)} to ${name}` : `Took ${quoted(task.title)} out of its folder`,
      action: { label: 'Undo', run: () => service.updateTask(task.id, { projectId: was || undefined }).then(touchTasks) },
    })
  }

  async function remove() {
    onOpenChange(false)
    // Back on the button first, so the question hands focus back to it if the answer is no.
    focusAnchor(anchorRef.current)
    if (!(await confirmDeleteTask(task.title))) return
    await service.deleteTask(task.id)
    onChanged()
  }

  return (
    <span ref={anchorRef} className="inline-flex">
      <IconButton
        size="sm"
        label="Move to a folder or delete"
        tipAlign="end"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More for ${task.title}`}
        onClick={() => onOpenChange(!open)}
      >
        <Ellipsis className="size-4" />
      </IconButton>
      <FolderMenu
        open={open}
        anchorRef={anchorRef}
        onClose={() => onOpenChange(false)}
        label={`More for ${task.title}`}
        heading="Move to folder"
        folders={folders}
        current={task.projectId && folders.some((folder) => folder.id === task.projectId) ? task.projectId : ''}
        onPick={(id) => void move(id)}
        onCreate={async (name) => {
          const folder = await service.createProject(name)
          touchTasks()
          return folder.id
        }}
      >
        <button
          type="button"
          role="menuitem"
          data-menu-item=""
          onClick={() => void remove()}
          className={cn(menuItem, 'text-danger')}
        >
          <Trash2 aria-hidden className="size-4 shrink-0" />
          Delete…
        </button>
      </FolderMenu>
    </span>
  )
}
