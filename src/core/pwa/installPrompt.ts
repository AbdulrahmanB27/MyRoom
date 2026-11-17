import { useSyncExternalStore } from 'react'

/**
 * The browser's offer to install the page as an app (Chromium's
 * `beforeinstallprompt`), kept so a control of ours can make it: a module
 * app's shell shows one quiet action instead of the browser's own banner.
 * A browser that never fires the event (Firefox, Safari) shows nothing —
 * there the install is in the browser's own menu.
 */

/** Chromium's event; TypeScript's DOM library does not have it. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

let offer: BeforeInstallPromptEvent | undefined
const listeners = new Set<() => void>()

function set(next: BeforeInstallPromptEvent | undefined) {
  offer = next
  for (const listener of listeners) listener()
}

/** Starts keeping the browser's offer. Call once, as the page boots: the event comes soon after it loads. */
export function watchInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Ours to make, from the shell's action: no banner from the browser.
    event.preventDefault()
    set(event as BeforeInstallPromptEvent)
  })
  window.addEventListener('appinstalled', () => set(undefined))
}

/** Whether the browser is offering to install this page right now. */
export function useInstallOffer(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => offer !== undefined,
  )
}

/** Shows the browser's own install dialog. An offer is good for one asking. */
export async function install(): Promise<void> {
  const asking = offer
  if (!asking) return
  set(undefined)
  await asking.prompt()
}
