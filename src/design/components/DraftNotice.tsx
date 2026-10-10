import { cn } from '../cn'

/**
 * Says an editor's unsaved changes are safe — kept as a draft if you
 * leave (core/drafts) — and offers to throw them away instead. `restored`:
 * they were brought back from last time.
 */
export function DraftNotice({ show, restored = false, onDiscard, className }: {
  show: boolean
  restored?: boolean
  onDiscard: () => void
  className?: string
}) {
  return (
    <span role="status" className={cn('text-xs text-ink-soft', className)}>
      {show && (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          {restored ? 'Draft restored' : 'Unsaved — kept if you leave'}
          <span aria-hidden>·</span>
          <button
            type="button"
            onClick={onDiscard}
            data-tip="Throw these changes away and go back to what's saved"
            data-tip-align="end"
            className="font-medium text-ink underline-offset-4 hover:underline"
          >
            Discard
          </button>
        </span>
      )}
    </span>
  )
}
