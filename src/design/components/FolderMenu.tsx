import { Check, Folder, FolderPlus } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { cn } from '../cn'
import { Button } from './Button'
import { Input } from './Input'
import { Popover } from './Popover'
import { focusAnchor, folderColor, menuItem } from './menu'

/** A folder as a menu or a header shows it. */
export interface FolderChoice {
  id: string
  name: string
  color?: string
}

/**
 * A folder's mark: its colour as a dot — or, for "No folder" (`none`), the folder outline. Both in one
 * 14px box, so names beside them line up.
 */
export function FolderMark({ color, none = false, small = false }: { color?: string; none?: boolean; small?: boolean }) {
  return (
    <span aria-hidden className={cn('flex shrink-0 items-center justify-center', small ? 'size-2' : 'size-3.5')}>
      {none ? (
        <Folder className="size-3.5 text-ink-soft" />
      ) : (
        <span className={cn('rounded-full', small ? 'size-2' : 'size-2.5')} style={{ backgroundColor: folderColor(color) }} />
      )}
    </span>
  )
}

export interface FolderMenuProps {
  open: boolean
  anchorRef: RefObject<HTMLElement | null>
  onClose: () => void
  /** The menu's name: 'More for Call the plumber'. */
  label: string
  /** Over the folders: 'Folder' (default), or 'Move to folder' in a row's menu. */
  heading?: string
  folders: FolderChoice[]
  /** The folder it's in now; '' for none. */
  current: string
  /** A folder chosen ('' for none), with its name ('' for none). The menu has closed already. */
  onPick: (id: string, name: string) => void
  /** A folder made from the menu: create it and return its id, which is then picked. */
  onCreate: (name: string) => Promise<string>
  align?: 'start' | 'end'
  /** As wide as its anchor at least (a picker under its field). */
  matchWidth?: boolean
  /** More actions under a line (a row's Delete). */
  children?: ReactNode
}

/**
 * The folders as a menu — No folder, each folder by name, then "New
 * folder…", which turns into a name field in place — drawn in a Popover,
 * so it works on the wallpaper. Focus moves in on open (onto the folder it
 * is in), ↑/↓ walk it, Home/End jump, Enter or a click chooses, Escape
 * closes it with focus back on its button. A row's "⋯" and FolderPicker
 * are both this, in every module with folders; each brings its own words.
 */
export function FolderMenu({
  open,
  anchorRef,
  onClose,
  label,
  heading = 'Folder',
  folders,
  current,
  onPick,
  onCreate,
  align = 'end',
  matchWidth = false,
  children,
}: FolderMenuProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  // Opened: onto the folder it is in (or the first row). Closed: start over next time.
  useEffect(() => {
    if (!open) {
      setNaming(false)
      setName('')
      return
    }
    const panel = panelRef.current
    const items = itemsIn(panel)
    ;(items.find((item) => item.getAttribute('aria-checked') === 'true') ?? items[0])?.focus({ preventScroll: true })
  }, [open])

  function close() {
    onClose()
    focusAnchor(anchorRef.current)
  }

  function pick(choice: FolderChoice) {
    close()
    if (choice.id !== current) onPick(choice.id, choice.id ? choice.name : '')
  }

  async function create() {
    const clean = name.trim()
    if (!clean || busy) return
    setBusy(true)
    try {
      const id = await onCreate(clean)
      close()
      // By the name typed: the folder is new, so the list this menu was drawn from doesn't hold it yet.
      onPick(id, clean)
    } finally {
      setBusy(false)
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      // Claimed: the Escape ladder must not also leave the page or close the overlay around it.
      event.preventDefault()
      if (naming) {
        setNaming(false)
        requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>('[data-new-folder]')?.focus())
      } else close()
      return
    }
    if (event.key === 'Tab') {
      onClose()
      return
    }
    if (naming) return
    const items = itemsIn(panelRef.current)
    const at = items.indexOf(document.activeElement as HTMLElement)
    const next =
      event.key === 'ArrowDown'
        ? (at + 1) % items.length
        : event.key === 'ArrowUp'
          ? (at - 1 + items.length) % items.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : -1
    if (next < 0) return
    event.preventDefault()
    items[next]?.focus()
  }

  const choices: FolderChoice[] = [{ id: '', name: 'No folder' }, ...folders]
  return (
    <Popover
      open={open}
      anchorRef={anchorRef}
      onDismiss={onClose}
      align={align}
      matchWidth={matchWidth}
      shape="list"
      ref={panelRef}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="max-h-80 w-max max-w-[min(18rem,calc(100vw-1rem))] min-w-52 p-1"
    >
      <p aria-hidden className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-ink-soft">
        {heading}
      </p>
      <div role="group" aria-label={heading}>
        {choices.map((choice) => {
          const chosen = choice.id === current
          return (
            <button
              key={choice.id || 'none'}
              type="button"
              role="menuitemradio"
              aria-checked={chosen}
              data-menu-item=""
              onClick={() => pick(choice)}
              className={cn(menuItem, 'text-ink')}
            >
              <FolderMark color={choice.color} none={!choice.id} />
              <span className={cn('min-w-0 flex-1 truncate', chosen && 'font-semibold')}>{choice.name}</span>
              {chosen && <Check aria-hidden className="size-4 shrink-0 text-ink-soft" />}
            </button>
          )
        })}
      </div>
      {naming ? (
        <form
          className="flex items-center gap-1.5 p-1"
          onSubmit={(event) => {
            event.preventDefault()
            void create()
          }}
        >
          <Input
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Folder name"
            aria-label="New folder name"
            autoComplete="off"
            className="min-w-0 flex-1"
          />
          <Button type="submit" size="sm" variant="primary" disabled={!name.trim() || busy} className="shrink-0">
            Add
          </Button>
        </form>
      ) : (
        <button
          type="button"
          role="menuitem"
          data-menu-item=""
          data-new-folder=""
          onClick={() => setNaming(true)}
          className={cn(menuItem, 'text-ink')}
        >
          <FolderPlus aria-hidden className="size-4 shrink-0 text-ink-soft" />
          New folder…
        </button>
      )}
      {children && (
        <>
          <div role="separator" className="mx-1 my-1 border-t border-line" />
          {children}
        </>
      )}
    </Popover>
  )
}

function itemsIn(panel: HTMLElement | null): HTMLElement[] {
  return panel ? Array.from(panel.querySelectorAll<HTMLElement>('[data-menu-item]')) : []
}
