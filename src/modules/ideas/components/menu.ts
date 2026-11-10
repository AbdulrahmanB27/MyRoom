import { cn } from '@/design/cn'
import { confirmAction } from '@/design/dialogs'
import { toastTitle } from '../utils/toastTitle'

/**
 * Every row of a menu: a button the arrow keys walk. The ring sits inside, where the list's scroll can't
 * clip it. No text colour of its own — the row says ink or danger.
 */
export const menuItem = cn(
  'flex w-full min-w-0 items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-left text-sm',
  'transition-colors duration-150 hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:-outline-offset-2',
  'pointer-coarse:py-2.5',
)

/** A folder's dot: its colour, or a quiet warm grey for one made before folders had colours. */
export function folderColor(color: string | undefined): string {
  return color ?? 'var(--color-ink-faint)'
}

/** Focus back on what opened a menu: the anchor itself, or the button inside it. */
export function focusAnchor(anchor: HTMLElement | null) {
  const target = anchor?.matches('button, input') ? anchor : anchor?.querySelector<HTMLElement>('button')
  target?.focus({ preventScroll: true })
}

/** Asks once, naming the idea, before it is deleted for good. True to go ahead. */
export function confirmDeleteIdea(title: string): Promise<boolean> {
  return confirmAction({
    title: `Delete ${toastTitle(title)}?`,
    message: "This can't be undone.",
    confirmLabel: 'Delete',
    tone: 'danger',
  })
}
