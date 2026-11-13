import { ChevronRight } from 'lucide-react'
import { cn } from '../cn'

export interface SummaryItem {
  id: string
  name: string
  /** The dot before the name: a folder's colour (an empty ring without). */
  color?: string
  /** What it holds or when, already worded: '5 open', 'Nov 3'. */
  meta?: string
  /** A warning after the meta, in the danger colour: '1 overdue'. */
  alert?: string
}

/**
 * A few of a module's things at a glance — its folders, what is in
 * progress — one quiet row each: a dot, the name, a word of what it holds,
 * the whole row opening it. The compact form of a list, for a page that
 * shows a module's parts together (its full view); the rows are flat, so
 * it sits in a panel without boxes inside the box.
 */
export function SummaryList({ items, onOpen }: { items: SummaryItem[]; onOpen: (id: string) => void }) {
  return (
    <ul className="-mx-2 space-y-0.5">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onOpen(item.id)}
            className={cn(
              'group flex min-h-9 w-full min-w-0 items-center gap-2.5 rounded-control px-2 text-left text-sm',
              'transition-colors duration-150 hover:bg-surface-2 pointer-coarse:min-h-11',
            )}
          >
            {/* Without a colour, a ring: an unfiled thing is no folder's colour, not a grey one. */}
            <span aria-hidden className="flex size-3.5 shrink-0 items-center justify-center">
              <span
                className={cn('size-2.5 rounded-full', !item.color && 'border border-line-strong')}
                style={item.color ? { backgroundColor: item.color } : undefined}
              />
            </span>
            <span className="min-w-0 flex-1 truncate text-ink">{item.name}</span>
            {(item.meta || item.alert) && (
              <span className="shrink-0 text-xs text-ink-soft tabular-nums">
                {item.meta}
                {item.alert && (
                  <span className="text-danger">
                    {item.meta && ' · '}
                    {item.alert}
                  </span>
                )}
              </span>
            )}
            <ChevronRight
              aria-hidden
              className="-mr-1 size-4 shrink-0 text-ink-soft opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
            />
          </button>
        </li>
      ))}
    </ul>
  )
}
