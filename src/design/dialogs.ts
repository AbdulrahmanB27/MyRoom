import { create } from 'zustand'

/**
 * The page's own confirm and notice dialogs, in place of the browser's
 * `window.confirm` / `window.alert`. Those open as separate windows: on
 * the desktop wallpaper nothing can reach them (one sat there,
 * unanswerable, over a delete), and they look like no part of the room.
 * These are drawn by `DialogHost` (mounted once by the runtime), queue
 * when several arrive at once, and answer through a promise.
 */

export interface ConfirmOptions {
  /** The question, e.g. 'Delete "Reading" for good?' */
  title: string
  /** What happens, in a sentence ('This can't be undone.'). */
  message?: string
  /** The button that goes ahead — say what it does ('Delete'). */
  confirmLabel?: string
  cancelLabel?: string
  /** 'danger' draws the confirm button in the danger colour: for anything that can't be undone (delete for good). */
  tone?: 'danger'
}

export interface DialogRequest extends ConfirmOptions {
  id: number
  kind: 'confirm' | 'notice'
  answer: (yes: boolean) => void
}

interface DialogsState {
  queue: DialogRequest[]
}

export const useDialogs = create<DialogsState>()(() => ({ queue: [] }))

let nextId = 1

function ask(kind: DialogRequest['kind'], options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const id = nextId++
    const answer = (yes: boolean) => {
      useDialogs.setState((state) => ({ queue: state.queue.filter((request) => request.id !== id) }))
      resolve(yes)
    }
    useDialogs.setState((state) => ({ queue: [...state.queue, { ...options, id, kind, answer }] }))
  })
}

/** Asks before doing something; true when the owner goes ahead. Escape or Cancel is no. */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return ask('confirm', options)
}

/** Tells the owner something that needs an answer of OK (a failed import, a file too big). */
export async function showNotice(title: string, message?: string): Promise<void> {
  await ask('notice', { title, message, confirmLabel: 'OK' })
}
