import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createSettingsService } from '@/core/settings/settingsService'
import { defaultRoomConfig, firstRoomConfig } from './presets'
import { createRoomConfigService } from './roomConfig'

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
})
