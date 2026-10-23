import { create } from 'zustand'

/**
 * Short, undoable confirmations after an action that changes a list —
 * 'Archived · Undo', 'Completed · Undo', 'Added to Tasks · Open'. Drawn by
 * `ToastHost` (mounted once by the runtime, beside DialogHost), bottom
 * centre, at most three at a time; each leaves on its own after
 * `duration`, held while the pointer or focus is on it. Never for errors
 * that need an answer — those are `showNotice` (design/dialogs).
 */

export interface ToastAction {
  /** One word or two ('Undo', 'Open'). */
  label: string
  /** Return the write's promise: the room's widgets read again once it has settled. */
  run: () => void | Promise<unknown>
}

export interface ToastOptions {
  /** What just happened, in a few words ('Archived “Tea journal”'). */
  message: string
  action?: ToastAction
  /** How long it stays, in ms (5000). */
  duration?: number
}

export interface Toast extends ToastOptions {
  id: number
}

interface ToastsState {
  toasts: Toast[]
}

const MAX_TOASTS = 3

export const useToasts = create<ToastsState>()(() => ({ toasts: [] }))

let nextId = 1

/** Shows a toast; returns its id (for `dismissToast`). The oldest goes when a fourth arrives. */
export function showToast(options: ToastOptions): number {
  const id = nextId++
  useToasts.setState((state) => ({ toasts: [...state.toasts, { duration: 5000, ...options, id }].slice(-MAX_TOASTS) }))
  return id
}

export function dismissToast(id: number): void {
  useToasts.setState((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }))
}
