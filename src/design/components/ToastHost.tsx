import { useEffect, useState } from 'react'
import { announceLocalDataChange } from '@/core/storage/changeFeed'
import { dismissToast, useToasts, type Toast } from '../toasts'

/**
 * Draws the toasts asked for through `showToast` (design/toasts): pills at
 * the bottom centre, above everything — room overlays, clear mode, dialogs —
 * and clear of the wallpaper band and a phone's home bar. Mounted once by
 * the runtime. The live region stays mounted, so each new toast is read out.
 */
export function ToastHost() {
  const toasts = useToasts((state) => state.toasts)
  return (
    // Fixed layers ignore the wallpaper band's padding; follow it by its CSS variables.
    <div
      role="status"
      className="pointer-events-none fixed z-[70] flex flex-col items-center gap-2 px-4"
      style={{
        right: 'var(--frame-right, 0px)',
        bottom: 'calc(var(--frame-bottom, 0px) + var(--room-preview-inset, 0px) + 1rem + env(safe-area-inset-bottom))',
        left: 'var(--frame-left, 0px)',
      }}
    >
      {toasts.map((toast) => (
        <ToastPill key={toast.id} toast={toast} />
      ))}
    </div>
  )
}

function ToastPill({ toast }: { toast: Toast }) {
  // Held while the pointer or focus is on it: time to read it, or reach Undo.
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held) return
    const timer = window.setTimeout(() => dismissToast(toast.id), toast.duration ?? 5000)
    return () => window.clearTimeout(timer)
  }, [held, toast.id, toast.duration])

  return (
    <div
      className="toast-in pointer-events-auto flex max-w-full items-center gap-3 rounded-full bg-ink px-4 py-2 text-sm text-canvas shadow-lift"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span className="min-w-0">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            dismissToast(toast.id)
            // The room's widgets and cards don't see an Undo pressed after its
            // overlay closed: once it has landed, they read again.
            void Promise.resolve(toast.action?.run()).finally(announceLocalDataChange)
          }}
          // On the ink pill the amber ring would vanish: ring in the pill's own text colour.
          className="-my-1 shrink-0 rounded-full px-2 py-1 font-semibold underline-offset-4 hover:underline focus-visible:outline-canvas"
        >
          {toast.action.label}
        </button>
      )}
    </div>
  )
}
