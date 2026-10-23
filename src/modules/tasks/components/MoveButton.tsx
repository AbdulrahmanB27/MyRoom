import type { ComponentType } from 'react'
import { cn } from '@/design/cn'

/** A card's one-click move between Today and Later: icon plus a short word, the tooltip says the rest. */
export function MoveButton({ label, title, icon: Icon, onClick }: {
  label: string
  title: string
  icon: ComponentType<{ className?: string }>
  onClick: () => void
}) {
  return (
    <button
      type="button"
      // data-tip, not title: native tooltips never show on the wallpaper.
      data-tip={title}
      data-tip-align="end"
      aria-label={title}
      onClick={onClick}
      // 32px to see; on touch the hit area reaches 44 without making the card taller (::before — the tip owns ::after).
      className={cn(
        'relative flex h-8 items-center gap-1.5 rounded-control px-2 text-xs font-medium text-ink-soft',
        'transition-colors duration-150 hover:bg-surface-2 hover:text-ink',
        "pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-1.5 pointer-coarse:before:content-['']",
      )}
    >
      <Icon className="size-4" />
      {label}
    </button>
  )
}
