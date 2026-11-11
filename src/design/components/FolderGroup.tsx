import { ChevronRight } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import type { IconComponent } from '@/core/types'
import { cn } from '../cn'
import { usePersistentToggle } from '../hooks/usePersistentToggle'

export interface FolderGroupProps {
  /** The folder's name, e.g. a category: 'Work'. */
  name: string
  /** How many items it holds, shown after the name (folded or not). */
  count?: number
  /** A warning after the count, in the danger colour ('1 overdue'): seen folded or not. */
  alert?: string
  /** A colour dot before the name (a category's colour). */
  color?: string
  /** An icon before the name instead of the dot, drawn in `color` (or ink-soft). */
  icon?: IconComponent
  /** Controls at the header's right: rename, add, a menu. Outside the toggle, so they never fold it. */
  actions?: ReactNode
  /**
   * Remembers open or folded on this device under this name
   * ('tasks.folder.work'), through usePersistentToggle. Without it the
   * folder starts at `defaultOpen` every time.
   */
  storageKey?: string
  /** Open at first (and while nothing is remembered). Default true. */
  defaultOpen?: boolean
  /** Controlled instead (a search that opens every folder): pass both. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Indent the contents under the name (default), or let them run full width. */
  indent?: boolean
  /** Layout only (margin). */
  className?: string
  children: ReactNode
}

/**
 * A folder in a list: a header row — chevron, colour dot or icon, name,
 * count, and actions at the right — over its items, folding away in
 * 180ms (at once with reduced motion). The header is one button with
 * aria-expanded; folded contents are inert, so Tab never walks into what
 * can't be seen. For grouping a module's items into categories (tasks,
 * ideas); a folder's open state is a view preference, never data.
 */
export function FolderGroup({
  name,
  count,
  alert,
  color,
  icon: Icon,
  actions,
  storageKey,
  defaultOpen = true,
  open: controlled,
  onOpenChange,
  indent = true,
  className,
  children,
}: FolderGroupProps) {
  const [remembered, setRemembered] = usePersistentToggle(storageKey, defaultOpen)
  const open = controlled ?? remembered
  const bodyId = useId()

  function toggle() {
    if (controlled === undefined) setRemembered(!open)
    onOpenChange?.(!open)
  }

  return (
    // A group, not a section: a list of folders mustn't fill the page with landmarks.
    <div role="group" aria-label={name} className={cn('min-w-0', className)}>
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={toggle}
          className={cn(
            'flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-control px-2 text-left text-sm text-ink',
            'transition-colors duration-150 hover:bg-surface-2 pointer-coarse:min-h-11',
          )}
        >
          <ChevronRight
            aria-hidden
            className={cn('folder-chevron size-4 shrink-0 text-ink-soft', open && 'rotate-90')}
          />
          {Icon ? (
            <Icon className="size-4 shrink-0" style={{ color: color ?? 'var(--color-ink-soft)' }} />
          ) : (
            color && <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
          )}
          <span className="truncate font-semibold">{name}</span>
          {count !== undefined && (
            <span className="shrink-0 text-xs text-ink-faint tabular-nums">
              <span className="sr-only">, </span>
              {count}
              <span className="sr-only"> {count === 1 ? 'item' : 'items'}</span>
            </span>
          )}
          {alert && (
            <span className="shrink-0 text-xs font-medium text-danger">
              <span className="sr-only">, </span>
              {alert}
            </span>
          )}
        </button>
        {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
      </div>
      {/* One column no wider than the group, so a long row truncates instead of pushing past it. */}
      <div id={bodyId} data-open={open ? '' : undefined} inert={!open} className="folder-body grid-cols-[minmax(0,1fr)]">
        <div className={cn('min-h-0 min-w-0', indent && 'pl-6')}>{children}</div>
      </div>
    </div>
  )
}
