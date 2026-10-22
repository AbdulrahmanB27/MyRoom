import { X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useEscapeLayer } from '../keyboard'
import { IconButton } from './IconButton'

export interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), ' +
  'select:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'

function focusablesIn(root: HTMLElement | null): HTMLElement[] {
  if (!root) return []
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((element) => element.getClientRects().length > 0)
}

/**
 * A dialog over everything. Escape closes it (the top rung of the Escape
 * ladder — design/keyboard); focus moves in on open (an autoFocus field
 * keeps it, else the first control of the body, else the dialog itself),
 * Tab stays inside, and focus returns to where it was on close.
 */
export function Modal({ open, ...props }: ModalProps) {
  if (!open) return null
  return <ModalDialog {...props} />
}

function ModalDialog({ title, onClose, children }: Omit<ModalProps, 'open'>) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  // Read while rendering, before an autoFocus child takes focus in the commit.
  const [returnTo] = useState(() => (typeof document === 'undefined' ? null : document.activeElement))
  useEscapeLayer(true, onClose, { level: 'dialog' })

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.contains(document.activeElement)) {
      // The body's first control, not the header's Close: it's what you came for.
      const first = focusablesIn(bodyRef.current)[0] ?? dialog
      first.focus({ preventScroll: true })
    }
    return () => {
      // A real close only: StrictMode's rehearsal unmount leaves the dialog in the page.
      if (dialog.isConnected) return
      const focusLost = document.activeElement === null || document.activeElement === document.body
      if (focusLost && returnTo instanceof HTMLElement && returnTo.isConnected) returnTo.focus({ preventScroll: true })
    }
  }, [returnTo])

  function keepTabInside(event: KeyboardEvent) {
    if (event.key !== 'Tab') return
    const items = focusablesIn(dialogRef.current)
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (!first || !last) {
      event.preventDefault()
    } else if (event.shiftKey && (active === first || active === dialogRef.current)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    // Fixed layers ignore the wallpaper band's padding; follow it by its CSS variables.
    // Top-aligned on phones, where the keyboard rises over the lower half; centred
    // from sm. A dialog taller than the screen scrolls with this layer rather than
    // inside itself, so its Selects' dropdowns are never clipped by the dialog.
    <div
      className="fixed z-50 flex items-start justify-center overflow-y-auto bg-scrim p-4 pt-[12vh] backdrop-blur-[2px] sm:pt-4"
      style={{
        top: 'var(--frame-top, 0px)',
        right: 'var(--frame-right, 0px)',
        bottom: 'var(--frame-bottom, 0px)',
        left: 'var(--frame-left, 0px)',
      }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="w-full max-w-lg rounded-panel border border-line bg-surface p-5 text-ink shadow-lift outline-none sm:my-auto dark:border-line-strong"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={keepTabInside}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg leading-tight font-semibold tracking-tight">{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
        <div ref={bodyRef}>{children}</div>
      </div>
    </div>
  )
}
