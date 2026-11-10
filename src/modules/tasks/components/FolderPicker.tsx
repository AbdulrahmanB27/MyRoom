import { ChevronDown } from 'lucide-react'
import { useRef, useState } from 'react'
import { fieldSurface } from '@/design/components/field'
import { cn } from '@/design/cn'
import { touchTasks, useTasksService } from '../hooks/useTasks'
import { FolderMark, FolderMenu, type FolderChoice } from './FolderMenu'

/**
 * Which folder, in a form (the detail page, quick add): looks like the
 * other menus there, and opens the folder menu, where "New folder…" makes
 * one and picks it. `value` '' is no folder.
 */
export function FolderPicker({ value, onChange, folders, className }: {
  value: string
  onChange: (id: string) => void
  folders: FolderChoice[]
  /** Layout only (width). */
  className?: string
}) {
  const service = useTasksService()
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const current = folders.find((folder) => folder.id === value)
  const name = current?.name ?? 'No folder'

  return (
    <span className={cn('relative inline-block min-w-0', className)}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Folder: ${name}`}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' || open) return
          event.preventDefault()
          setOpen(true)
        }}
        className={cn(fieldSurface, 'flex w-full items-center gap-2 px-2.5 py-2 text-left')}
      >
        <FolderMark color={current?.color} none={!current} />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <ChevronDown aria-hidden className={cn('size-3.5 shrink-0 text-ink-soft transition-transform duration-150', open && 'rotate-180')} />
      </button>
      <FolderMenu
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        label="Folder"
        folders={folders}
        current={current ? value : ''}
        onPick={onChange}
        onCreate={async (folderName) => {
          const folder = await service.createProject(folderName)
          touchTasks()
          return folder.id
        }}
        align="start"
        matchWidth
      />
    </span>
  )
}
