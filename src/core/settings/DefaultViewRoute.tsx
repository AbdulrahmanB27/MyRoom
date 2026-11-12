import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useModuleBasePath } from '../hooks/useModuleBasePath'
import { useFullView } from '../runtime/fullView'
import { useModuleSettings } from './useModuleSettings'

/**
 * Navigation state for "the module's home view" — as opposed to opening
 * the module, which follows "Opens on": `navigate(base, { state: HOME_STATE })`.
 */
export const HOME_STATE = { home: true } as const

/**
 * Honors a module's defaultView setting at its index route: renders the
 * built-in home when unset, otherwise redirects to the chosen tab.
 *
 * Opening the module follows the setting, but a tab that points at the
 * module root must still reach the home view — otherwise changing "Opens
 * on" makes that tab unreachable. Such a tab navigates with
 * `{ state: { home: true } }`, which renders the home without redirecting.
 *
 * Where a shell shows the module's full view (core/runtime/fullView), the
 * home is that instead, whatever "Opens on" says: the full view is where
 * the module opens there.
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
  const { state } = useLocation()
  const fullView = useFullView()
  if (fullView) return <fullView.Component />
  if ((state as { home?: unknown } | null)?.home === HOME_STATE.home) return <>{home}</>
  if (settings === undefined) return null
  const path = pathsByView[String(settings.defaultView ?? '')] ?? ''
  return path ? <Navigate to={`${base}/${path}`} replace /> : <>{home}</>
}
