import { GripVertical } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '../cn'
import type { useDragReorder } from '../useDragReorder'

/** What `itemProps(id)` gives an item — for components that hand it on to their outer element. */
export type ReorderItemProps = ReturnType<ReturnType<typeof useDragReorder>['itemProps']>

/**
 * The grip of a list in its own order (useDragReorder): drag it, or focus it
 * and use the arrow keys. Spread `handleProps(id)` on it. A plain click does
 * nothing — above all it must not open the card it sits on.
 */
export function ReorderGrip({ name, className, onClick, ...handle }: ComponentProps<'button'> & {
  /** The item's name, for the label: "Move Reading". */
  name: string
}) {
  return (
    <button
      type="button"
      aria-label={`Move ${name}`}
      data-tip="Drag to reorder"
      data-tip-align="start"
      onClick={(event) => {
        event.stopPropagation()
        onClick?.(event)
      }}
      className={cn(
        'flex shrink-0 cursor-grab items-center justify-center rounded text-ink-soft/60 transition-colors duration-150',
        'hover:text-ink focus-visible:text-ink',
        className,
      )}
      {...handle}
    >
      <GripVertical className="size-4" />
    </button>
  )
}
