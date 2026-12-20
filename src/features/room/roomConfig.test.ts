import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createSettingsService } from '@/core/settings/settingsService'
import { runBootMigrations } from '@/core/storage/migrations'
import type { BaseEntity, StorageInterface } from '@/core/types'
import { defaultRoomConfig, firstRoomConfig, withPreset } from './presets'
import { createRoomConfigService } from './roomConfig'
import { loadRoomConfig, saveRoomConfig, useRoomConfig } from './roomConfigStore'

const service = (storage = createMemoryStorage()) => createRoomConfigService(storage, defaultRoomConfig, firstRoomConfig)

describe('room config', () => {
  it('opens a room no one has set up as the clear glass dock', async () => {
    const room = await service().load()
    expect(room.background).toBe('clear')
    expect(room.clearLayout).toBe('dock')
  })

  it('keeps a room that was ever saved on the illustrated room when it never chose a background', async () => {
    const storage = createMemoryStorage()
    await createSettingsService(storage).updateScoped('room', { showHints: false })
    const room = await service(storage).load()
    expect(room.background).toBeUndefined()
    expect(room.showHints).toBe(false)
  })

  it('stays clear after its first small change', async () => {
    const storage = createMemoryStorage()
    await service(storage).update({ showHints: false })
    const room = await service(storage).load()
    expect(room.background).toBe('clear')
    expect(room.clearLayout).toBe('dock')
    expect(room.showHints).toBe(false)
  })

  it('keeps both of two first changes made at once', async () => {
    const room = service()
    await Promise.all([room.update({ background: 'room' }), room.update({ showHints: false })])
    const loaded = await room.load()
    expect(loaded.background).toBe('room')
    expect(loaded.showHints).toBe(false)
  })

  it('keeps the last saved room when saving fails and publishes the draft only after retry succeeds', async () => {
    const storage = createMemoryStorage()
    await service(storage).save(defaultRoomConfig)
    const saved = await loadRoomConfig(storage)
    const draft = withPreset(saved, 'pine-cabin-3d')
    const unavailable: StorageInterface = {
      ...storage,
      store<T extends BaseEntity>(collection: string) {
        return {
          ...storage.store<T>(collection),
          async update(): Promise<T> {
            throw new Error('write failed')
          },
        }
      },
    }

    await expect(saveRoomConfig(unavailable, draft)).rejects.toThrow('write failed')
    expect(useRoomConfig.getState().config).toBe(saved)
    expect(await service(storage).load()).toEqual(saved)
    const retry = saveRoomConfig(storage, draft)
    expect(useRoomConfig.getState().config).toBe(saved)
    await retry
    expect(useRoomConfig.getState().config).toBe(draft)
    expect(await service(storage).load()).toEqual(draft)
  })
})

// Flags as an older dataset carries them: it booted before the room could start clear.
const EARLIER_FLAGS = { sleepToSchedule: true, foldScheduleSeedCopies: true, foldSettingsCopies: true }

describe('the room a dataset opens on after the boot migrations', () => {
  it('opens a new install on the clear dock', async () => {
    const storage = createMemoryStorage()
    const room = await loadRoomConfig(storage)
    expect(room.background).toBe('clear')
    expect(room.clearLayout).toBe('dock')
    expect(await createSettingsService(storage).getScoped('room', {})).toEqual({})
  })

  it('keeps an older dataset that never saved its room on the illustrated room', async () => {
    const storage = createMemoryStorage()
    await createSettingsService(storage).updateScoped('migrations', EARLIER_FLAGS)
    const room = await loadRoomConfig(storage)
    expect(room.background).toBe('room')
    expect(room.hotspots).toEqual(defaultRoomConfig.hotspots)
  })

  it('leaves a room an older dataset saved as it was', async () => {
    const storage = createMemoryStorage()
    const settings = createSettingsService(storage)
    await settings.updateScoped('migrations', EARLIER_FLAGS)
    await settings.updateScoped('room', { showHints: false })
    await runBootMigrations(storage)
    expect(await settings.getScoped('room', {})).toEqual({ showHints: false })
    expect((await loadRoomConfig(storage)).background).toBeUndefined()
  })
})
