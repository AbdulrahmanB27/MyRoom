import type { ComponentType } from 'react'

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
      className="flex h-8 items-center gap-1.5 rounded-control px-2 text-xs font-medium text-ink-soft transition-colors duration-150 hover:bg-surface-2 hover:text-ink pointer-coarse:h-10"
    >
      <Icon className="size-3.5" />
      {label}
    </button>
  )
}
