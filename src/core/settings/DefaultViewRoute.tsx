import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useModuleBasePath } from '../hooks/useModuleBasePath'
import { useModuleSettings } from './useModuleSettings'

/**
 * Honors a module's defaultView setting at its index route: renders the
 * built-in home when unset, otherwise redirects to the chosen tab.
 */
export function DefaultViewRoute({ moduleId, defaults, pathsByView, home }: {
  moduleId: string
  defaults: Record<string, unknown>
  /** navItem id → route path ('' = the built-in home). */
  pathsByView: Record<string, string>
  home: ReactNode
}) {
  const settings = useModuleSettings(moduleId, defaults)
  const base = useModuleBasePath(moduleId)
  if (settings === undefined) return null
  const path = pathsByView[String(settings.defaultView ?? '')] ?? ''
  return path ? <Navigate to={`${base}/${path}`} replace /> : <>{home}</>
}
