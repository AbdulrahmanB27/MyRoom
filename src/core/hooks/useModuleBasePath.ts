import { useLocation } from 'react-router-dom'

/**
 * Returns the URL prefix a module is mounted under, e.g. '/ideas' in
 * standalone or '/simple/ideas' in the hub. Modules build their internal
 * links from this so navigation works identically in every shell.
 * (Relative links inside splat routes shift with the matched URL in
 * react-router v7, so absolute paths from this base are more reliable.)
 */
export function useModuleBasePath(basePath: string): string {
  const { pathname } = useLocation()
  const marker = `/${basePath}`
  const index = pathname.indexOf(marker)
  return index === -1 ? marker : pathname.slice(0, index + marker.length)
}
