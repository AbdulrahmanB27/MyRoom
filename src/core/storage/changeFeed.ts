import { create } from 'zustand'

/**
 * Cross-window change feed. Windows of one origin — the desktop app's
 * wallpaper layers and its window, or two browser tabs — each hold their
 * own view of settings and data. A write in one announces itself through
 * a localStorage key; the `storage` event (which fires only in *other*
 * windows) bumps a counter here, and hooks that depend on the counter
 * reload. Nothing is transferred but the nudge; readers fetch as usual.
 */
const SETTINGS_KEY = 'myroom.settings.changed'
const DATA_KEY = 'myroom.data.changed'

interface RemoteChanges {
  /** Bumped when another window saved settings (app, room, module). */
  settings: number
  /**
   * Bumped when another window wrote entity data through the companion, or
   * when this one announced a change of its own (announceLocalDataChange).
   */
  data: number
}

export const useRemoteChanges = create<RemoteChanges>(() => ({ settings: 0, data: 0 }))

function announce(key: string, detail: string): void {
  try {
    localStorage.setItem(key, detail)
  } catch {
    // Storage blocked: other windows catch up on their next boot.
  }
}

export const announceSettingsChange = () => announce(SETTINGS_KEY, String(Date.now()))
export const announceDataChange = (collection: string) => announce(DATA_KEY, `${collection}@${Date.now()}`)

/**
 * A change made in this window that the room's live views — widget cards,
 * the board's quote, glows — wouldn't see coming, such as a toast's Undo
 * pressed after its overlay closed: they reload as for another window's write.
 */
export const announceLocalDataChange = () => useRemoteChanges.setState((state) => ({ data: state.data + 1 }))

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === SETTINGS_KEY) useRemoteChanges.setState((state) => ({ settings: state.settings + 1 }))
    if (event.key === DATA_KEY) useRemoteChanges.setState((state) => ({ data: state.data + 1 }))
  })
}
