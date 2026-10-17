import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, type To } from 'react-router-dom'
import { cn } from '../cn'

export interface DetailToolbarProps {
  /** Where back goes: the list this item was opened from. */
  backTo: To
  /** The list's name, beside the arrow ('Ideas'). */
  backLabel: string
  /**
   * Secondary actions (Pin, Favourite, Archive). On a phone they show icons
   * only — put each label in `<span className="hidden sm:inline">` and give
   * the button `aria-label` and `data-tip`, so the row fits at 390px:
   *   <Button size="sm" variant="ghost" aria-label="Archive" data-tip="Off the lists…">
   *     <Archive className="size-4" /> <span className="hidden sm:inline">Archive</span>
   *   </Button>
   */
  actions?: ReactNode
  /** The draft notice (`<DraftNotice …/>`): beside the actions on a wide page, on its own line under them when narrow. */
  notice?: ReactNode
  /** The primary action, always labelled (Save). */
  primary?: ReactNode
  className?: string
}

/**
 * The one header row of every detail and editor page: back on the left; the
 * actions, the draft notice and the primary action on the right. Everything
 * stays in flow — nothing absolutely placed over the panel below — and the
 * row never runs off a phone's screen.
 */
export function DetailToolbar({ backTo, backLabel, actions, notice, primary, className }: DetailToolbarProps) {
  // Laid out by its own width, not the screen's: a 600px room overlay gets the
  // narrow arrangement too, where the notice has a line of its own.
  return (
    <div className={cn('@container', className)}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 @xl:grid-cols-[auto_minmax(0,1fr)_auto]">
        <Link
          to={backTo}
          className={cn(
            // A real hit area (36px, 40 on touch) whose text still lines up with the page.
            '-ml-2 inline-flex items-center gap-1.5 justify-self-start rounded-control px-2 py-2 text-sm text-ink-soft',
            'transition-colors duration-150 hover:bg-surface-2 hover:text-ink pointer-coarse:py-2.5',
          )}
        >
          <ArrowLeft className="size-4" /> {backLabel}
        </Link>
        {(actions || primary) && (
          <div className="col-start-2 row-start-1 flex flex-wrap items-center justify-end gap-1 sm:gap-2 @xl:col-start-3">
            {actions}
            {primary}
          </div>
        )}
        {notice && (
          // Narrow, the notice takes a line of its own under the actions — spaced
          // only while it says something (DraftNotice keeps its empty live region
          // mounted). Wide, it sits beside them and may wrap.
          <div
            className={cn(
              'col-span-2 row-start-2 min-w-0 text-right [&_*]:whitespace-normal',
              '@max-xl:has-[[role=status]>*]:mt-1.5 @xl:col-span-1 @xl:col-start-2 @xl:row-start-1',
            )}
          >
            {notice}
          </div>
        )}
      </div>
    </div>
  )
}
