import { Navigate } from 'react-router-dom'

/** Hub landing: room on desktop, simple on mobile (docs/NAVIGATION_MODEL.md). */
export function HubIndexRedirect() {
  const mobile = window.matchMedia('(max-width: 767px)').matches
  return <Navigate to={mobile ? '/simple' : '/room'} replace />
}
