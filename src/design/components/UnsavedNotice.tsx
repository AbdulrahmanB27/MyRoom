import { cn } from '../cn'
import { comboText } from '../keyboard'

/**
 * The first Escape's warning over unsaved work (useUnsavedEscape): a
 * small pill while `show`. The live region stays mounted so the warning
 * is announced; `className` places it, `tone` 'room' suits the wallpaper.
 */
export function UnsavedNotice({ show, tone = 'panel', className }: {
  show: boolean
  tone?: 'panel' | 'room'
  className?: string
}) {
  return (
    <span role="status" className={cn('pointer-events-none', className)}>
      {show && (
        <span
          className={cn(
            'block rounded-full border text-xs whitespace-nowrap',
            tone === 'room'
              ? 'border-white/15 bg-black/75 px-3.5 py-1.5 text-room-ink backdrop-blur-sm'
              : 'border-line bg-surface px-3 py-1 text-ink shadow-lift',
          )}
        >
          Unsaved changes — {comboText('escape')} again to discard, {comboText('mod+s')} to save
        </span>
      )}
    </span>
  )
}
