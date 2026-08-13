import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { DEFAULT_APP_SETTINGS } from '@/core/types'
import { createSettingsService } from './settingsService'

describe('settings service', () => {
  it('returns defaults when nothing is stored', async () => {
    const service = createSettingsService(createMemoryStorage())
    // Compared against the source of truth: adding a default is not a
    // behavior change, and shouldn't need this test edited.
    expect(await service.getAppSettings()).toEqual(DEFAULT_APP_SETTINGS)
    expect(await service.getModuleSettings('ideas', { defaultView: 'inbox' })).toEqual({
      defaultView: 'inbox',
    })
  })

  it('merges stored values over defaults and persists updates', async () => {
    const storage = createMemoryStorage()
    const service = createSettingsService(storage)
    await service.updateAppSettings({ defaultShell: 'simple' })
    expect((await service.getAppSettings()).defaultShell).toBe('simple')

    await service.updateModuleSettings('habits', { weekStartsOn: 'sunday' })
    expect(await service.getModuleSettings('habits', { weekStartsOn: 'monday', other: 1 })).toEqual({
      weekStartsOn: 'sunday',
      other: 1,
    })
  })

  it('keeps scopes independent', async () => {
    const service = createSettingsService(createMemoryStorage())
    await service.updateModuleSettings('ideas', { defaultView: 'all' })
    expect(await service.getModuleSettings('tasks', { defaultView: 'inbox' })).toEqual({
      defaultView: 'inbox',
    })
  })
})
