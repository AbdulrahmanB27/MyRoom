import { create } from 'zustand'
import { defaultRoomConfig } from './presets'
import { createRoomConfigService, type RoomConfig } from './roomConfig'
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

const service = (storage: StorageInterface) => createRoomConfigService(storage, defaultRoomConfig)

export async function loadRoomConfig(storage: StorageInterface): Promise<RoomConfig> {
  const startedAt = writes
  const config = await service(storage).load()
  if (writes === startedAt) useRoomConfig.setState({ config })
  return useRoomConfig.getState().config ?? config
}

/** Change some fields: applied here first, then persisted. */
export async function updateRoomConfig(storage: StorageInterface, patch: Partial<RoomConfig>): Promise<void> {
  writes++
  const current = useRoomConfig.getState().config ?? (await service(storage).load())
  useRoomConfig.setState({ config: { ...current, ...patch } })
  await service(storage).update(patch)
}

/** Replace the whole config (the room editor's Save). */
export async function saveRoomConfig(storage: StorageInterface, config: RoomConfig): Promise<void> {
  writes++
  useRoomConfig.setState({ config })
  await service(storage).save(config)
}
