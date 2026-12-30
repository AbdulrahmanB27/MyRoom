import { create } from 'zustand'
import { queueWith } from './writeQueue'
import type { BaseEntity, EntityStore, StorageInterface } from '../types'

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
  /**
   * Bumped by every write this window itself makes through the companion —
   * for what follows the data as such (the reminders plan), never for
   * redrawing a view: those re-read after their own writes already.
   */
  written: number
}

export const useRemoteChanges = create<RemoteChanges>(() => ({ settings: 0, data: 0, written: 0 }))

function announce(key: string, detail: string): void {
  try {
    localStorage.setItem(key, detail)
  } catch {
    // Storage blocked: other windows catch up on their next boot.
  }
}

export const announceSettingsChange = () => announce(SETTINGS_KEY, String(Date.now()))
export const announceDataChange = (collection: string) => {
  announce(DATA_KEY, `${collection}@${Date.now()}`)
  useRemoteChanges.setState((state) => ({ written: state.written + 1 }))
}

/**
 * A change made in this window that the room's live views — widget cards,
 * the board's quote, glows — wouldn't see coming, such as a toast's Undo
 * pressed after its overlay closed: they reload as for another window's write.
 */
export const announceLocalDataChange = () => useRemoteChanges.setState((state) => ({ data: state.data + 1 }))

/** How long a burst of writes (a drag renumbering a list) waits to be announced, once. */
const ANNOUNCE_DELAY = 100

/**
 * `storage` itself, except that every write that lands — while `active()`
 * says so — also announces a local data change, once per burst. For views
 * that each read their own copy of a module's data and re-read only after
 * their own writes: a module's full view in the room's overlay, where a task
 * ticked on Today must leave the counts and the chart beside it. Reads pass straight
 * through and announce nothing, so a view that re-reads on the announcement
 * never sets off another. Writes take turns with the wrapped storage's
 * (inTurn), as if made through it.
 */
export function announcingStorage(storage: StorageInterface, active: () => boolean = () => true): StorageInterface {
  let timer: ReturnType<typeof setTimeout> | undefined
  const announce = () => {
    if (!active()) return
    clearTimeout(timer)
    timer = setTimeout(announceLocalDataChange, ANNOUNCE_DELAY)
  }
  const announced = <A extends unknown[], R>(write: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      const result = await write(...args)
      announce()
      return result
    }
  const wrapper: StorageInterface = {
    kind: storage.kind,
    store<T extends BaseEntity>(collection: string): EntityStore<T> {
      const inner = storage.store<T>(collection)
      return {
        list: (query) => inner.list(query),
        getById: (id) => inner.getById(id),
        search: (text, fields) => inner.search(text, fields),
        create: announced((input, options) => inner.create(input, options)),
        update: announced((id, patch, expected) => inner.update(id, patch, expected)),
        delete: announced((id) => inner.delete(id)),
        archive: announced((id, archived, archivedAt) => inner.archive(id, archived, archivedAt)),
      }
    },
    exportData: (collections) => storage.exportData(collections),
    importData: announced((bundle, mode) => storage.importData(bundle, mode)),
    clear: announced(() => storage.clear()),
  }
  queueWith(wrapper, storage)
  return wrapper
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === SETTINGS_KEY) useRemoteChanges.setState((state) => ({ settings: state.settings + 1 }))
    if (event.key === DATA_KEY) useRemoteChanges.setState((state) => ({ data: state.data + 1 }))
  })
}
