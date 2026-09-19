import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconButton } from './IconButton'

export interface ModalProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

export function Modal({ open, title, onClose, children }: ModalProps) {
  if (!open) return null
  return (
    // Fixed layers ignore the wallpaper band's padding; follow it by its CSS variables.
    <div
      className="fixed z-50 flex items-center justify-center bg-black/40 p-4"
      style={{
        top: 'var(--frame-top, 0px)',
        right: 'var(--frame-right, 0px)',
        bottom: 'var(--frame-bottom, 0px)',
        left: 'var(--frame-left, 0px)',
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-panel border border-line bg-surface p-5 text-ink shadow-lift"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
        {children}
      </div>
    </div>
  )
}
