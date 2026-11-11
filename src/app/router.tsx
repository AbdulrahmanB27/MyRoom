import { createHashRouter } from 'react-router-dom'
import '@/modules'
import { registry } from '@/core/registry/registry'
import { LinksProvider } from '@/core/links/LinksProvider'
import { RuntimeProvider } from '@/core/runtime/RuntimeProvider'
import { HubIndexRedirect } from './HubIndexRedirect'
import { RoomShell } from './shells/RoomShell'
import { SimpleShell } from './shells/SimpleShell'
import { StandaloneShell } from './shells/StandaloneShell'
import { SettingsView } from '@/features/settings/SettingsView'
import { Dashboard } from './views/Dashboard'
import { HubModuleView } from './views/HubModuleView'
import { NotFound } from './views/NotFound'

/**
 * All routes derive from the registry: hub routes for hub-capable
 * modules, top-level standalone routes (/{basePath}) for standalone-
 * capable ones. The shells never hardcode module knowledge.
 */
export function createAppRouter() {
  const modules = registry.getAll()

  // Hash-based history so the same build runs on a web server, as the
  // new-tab extension and straight off file:// — none of which falls back
  // to index.html for a path it doesn't know.
  return createHashRouter([
    { path: '/', element: <HubIndexRedirect /> },
    {
      // Splat: module overlays open at /room/<basePath> on the wallpaper.
      path: '/room/*',
      element: (
        <RuntimeProvider shell="room">
          {/* Hub shells provide cross-module linking; standalone never does. */}
          <LinksProvider manifests={modules} pathPrefix="/room">
            <RoomShell />
          </LinksProvider>
        </RuntimeProvider>
      ),
    },
    {
      path: '/simple',
      element: (
        <RuntimeProvider shell="simple">
          <LinksProvider manifests={modules} pathPrefix="/simple">
            <SimpleShell />
          </LinksProvider>
        </RuntimeProvider>
      ),
      children: [
        { index: true, element: <Dashboard /> },
        { path: 'settings', element: <SettingsView /> },
        ...modules
          .filter((module) => module.supportsHub)
          .map((module) => ({
            path: `${module.basePath}/*`,
            element: <HubModuleView module={module} />,
          })),
        // A wrong address in simple mode stays in it, with the way Home.
        { path: '*', element: <NotFound inSimple /> },
      ],
    },
    ...modules
      .filter((module) => module.supportsStandalone)
      .map((module) => ({
        path: `/${module.basePath}/*`,
        element: (
          <RuntimeProvider shell="standalone">
            <StandaloneShell module={module} />
          </RuntimeProvider>
        ),
      })),
    { path: '*', element: <NotFound /> },
  ])
}
