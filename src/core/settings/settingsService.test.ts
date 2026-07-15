import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { createSettingsService } from './settingsService'

describe('settings service', () => {
  it('returns defaults when nothing is stored', async () => {
    const service = createSettingsService(createMemoryStorage())
    expect(await service.getAppSettings()).toEqual({ defaultShell: 'room', theme: 'light' })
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
