import { useAsyncValue } from '../hooks/useAsyncValue'
import { useStorage } from '../runtime/RuntimeProvider'
import { createSettingsService } from './settingsService'

/**
 * A module's stored settings merged over its defaults. undefined while
 * loading. Pass a version dep and bump it after updates to re-read.
 */
export function useModuleSettings<T extends Record<string, unknown>>(
  moduleId: string,
  defaults: T,
  version = 0,
): T | undefined {
  const storage = useStorage()
  return useAsyncValue(
    () => createSettingsService(storage).getModuleSettings(moduleId, defaults) as Promise<T>,
    [storage, moduleId, version],
  )
}
