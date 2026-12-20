import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { defaultRoomConfig, firstRoomConfig, withCurrentPreset } from './presets'
import { createRoomConfigService, type RoomConfig } from './roomConfig'
import { runBootMigrations } from '@/core/storage/migrations'
import type { StorageInterface } from '@/core/types'

/**
 * The room's config as this window sees it. A save in another window
 * arrives through the change feed (RoomShell reloads on it), but the
 * feed never fires in the window that wrote — so everything here that
 * changes the room (Settings → Room, the editor, the hints toggle) goes
 * through this store and the room behind it follows at once. It also
 * outlives RoomShell: back from simple mode, the room shows straight
 * away instead of blanking while it reloads.
 */
interface RoomConfigState {
  /** null until the first load. */
  config: RoomConfig | null
}

export const useRoomConfig = create<RoomConfigState>(() => ({ config: null }))

// Bumped by every local write: a load that started before one must not
// land after it and roll the change back.
let writes = 0

const service = (storage: StorageInterface) => createRoomConfigService(storage, defaultRoomConfig, firstRoomConfig)

// The first read waits for the boot migrations: one of them decides what a
// room never saved shows (keepIllustratedRoom), and a read before it would
// open an older dataset's room clear. Once they have run, reads go straight on.
const migrated = new WeakSet<StorageInterface>()
async function afterMigrations(storage: StorageInterface): Promise<void> {
  if (migrated.has(storage)) return
  try {
    await runBootMigrations(storage)
    migrated.add(storage)
  } catch {
    // Logged at boot (useBootMigrations). The room still loads; the next read tries them again.
  }
}

// A room saved on a preset that has since been retired reads as today's.
const read = async (storage: StorageInterface) => {
  await afterMigrations(storage)
  return withCurrentPreset(await service(storage).load())
}

export async function loadRoomConfig(storage: StorageInterface): Promise<RoomConfig> {
  const startedAt = writes
  const config = await read(storage)
  if (writes === startedAt) useRoomConfig.setState({ config })
  return useRoomConfig.getState().config ?? config
}

// A room that can't be read yet is asked for again, ever less often: one
// shared from another PC can't be read while that PC sleeps, or for the
// seconds the network takes to come back after a wake. Asked only once, a
// wallpaper that reloaded then stayed a blank screen until someone
// reloaded it again (tasks/lessons.md).
const RETRY_FIRST_MS = 2_000
const RETRY_MAX_MS = 30_000

/**
 * Load the room's config into the store — again when `revision` changes
 * (another window saved it) — and keep trying until it arrives. True while
 * the last try failed: the room says it is waiting.
 */
export function useRoomConfigLoad(storage: StorageInterface, revision: unknown): boolean {
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    let cancelled = false
    let failures = 0
    let retry: number | undefined
    const attempt = () => {
      window.clearTimeout(retry)
      retry = undefined
      loadRoomConfig(storage).then(
        () => {
          if (cancelled) return
          failures = 0
          setWaiting(false)
        },
        () => {
          if (cancelled) return
          failures++
          setWaiting(true)
          retry = window.setTimeout(attempt, Math.min(RETRY_FIRST_MS * 2 ** (failures - 1), RETRY_MAX_MS))
        },
      )
    }
    // Back online, or shown again (a wallpaper thawed after a wake): a try
    // that was waiting its turn goes now.
    const now = () => {
      if (retry !== undefined && document.visibilityState === 'visible') attempt()
    }
    attempt()
    window.addEventListener('online', now)
    document.addEventListener('visibilitychange', now)
    return () => {
      cancelled = true
      window.clearTimeout(retry)
      window.removeEventListener('online', now)
      document.removeEventListener('visibilitychange', now)
    }
  }, [storage, revision])
  return waiting
}

/** Change some fields: applied here first, then persisted. */
export async function updateRoomConfig(storage: StorageInterface, patch: Partial<RoomConfig>): Promise<void> {
  writes++
  const current = useRoomConfig.getState().config ?? (await read(storage))
  useRoomConfig.setState({ config: { ...current, ...patch } })
  await service(storage).update(patch)
}

/** Publish an editor draft only once its write succeeds. A failed draft stays in the editor for retry. */
export async function saveRoomConfig(storage: StorageInterface, config: RoomConfig): Promise<void> {
  await service(storage).save(config)
  writes++
  useRoomConfig.setState({ config })
}
