import { Navigate } from 'react-router-dom'
import { getStorage } from '@/core/storage/createStorage'
import { resolveRuntime } from '@/core/runtime/runtime'
import { createSettingsService } from '@/core/settings/settingsService'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'

/**
 * Hub landing: the configured default shell on desktop, simple on
 * mobile (docs/NAVIGATION_MODEL.md).
 */
export function HubIndexRedirect() {
  const mobile = window.matchMedia('(max-width: 767px)').matches
  const settings = useAsyncValue(async () => {
    const storage = getStorage(resolveRuntime('simple').mode)
    return createSettingsService(storage).getAppSettings()
  }, [])

  if (mobile) return <Navigate to="/simple" replace />
  if (settings === undefined) return null
  return <Navigate to={settings.defaultShell === 'simple' ? '/simple' : '/room'} replace />
}
