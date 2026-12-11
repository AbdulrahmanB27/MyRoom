import { createHashRouter, Navigate } from 'react-router-dom'
import '@/modules'
import { registry } from '@/core/registry/registry'
import { DOCK_WINDOW } from '@/core/desktop/dockWindow'
import { LinksProvider } from '@/core/links/LinksProvider'
import { moduleAppId } from '@/core/pwa/moduleApp'
import { RuntimeProvider } from '@/core/runtime/RuntimeProvider'
import type { ModuleManifest } from '@/core/types'
import { HubIndexRedirect } from './HubIndexRedirect'
import { DockShell } from './shells/DockShell'
import { RoomShell } from './shells/RoomShell'
import { SimpleShell } from './shells/SimpleShell'
import { StandaloneShell } from './shells/StandaloneShell'
import { RemindersRefresh } from '@/features/reminders/RemindersHost'
import { SettingsView } from '@/features/settings/SettingsView'
import { Dashboard } from './views/Dashboard'
import { HubModuleView } from './views/HubModuleView'
import { NotFound } from './views/NotFound'

/** A module by itself, at /{basePath}: the standalone shell, no hub around it. */
const standaloneRoute = (module: ModuleManifest) => ({
  path: `/${module.basePath}/*`,
  element: (
    <RuntimeProvider shell="standalone">
      <StandaloneShell module={module} />
    </RuntimeProvider>
  ),
})

/**
 * All routes derive from the registry: hub routes for hub-capable
 * modules, top-level standalone routes (/{basePath}) for standalone-
 * capable ones. The shells never hardcode module knowledge.
 */
export function createAppRouter() {
  const modules = registry.getAll()

  // A module's own app (tasks/index.html — src/core/pwa/moduleApp.ts) is
  // that module and nothing else: the same standalone route, no hub to
  // wander into, and every other address leads back to it.
  const appId = moduleAppId()
  const app = modules.find((module) => module.id === appId && module.supportsStandalone)
  if (app) {
    return createHashRouter([
      standaloneRoute(app),
      { path: '*', element: <Navigate to={`/${app.basePath}`} replace /> },
    ])
  }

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
            {/* In the desktop app's dock window, the dock over the windows in the room's place. */}
            {DOCK_WINDOW ? <DockShell /> : <RoomShell />}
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
    ...modules.filter((module) => module.supportsStandalone).map(standaloneRoute),
    {
      // Opened unseen by the desktop app to plan the reminders again (docs/COMPANION.md → "Reminders").
      path: '/reminders',
      element: (
        <RuntimeProvider shell="simple">
          <RemindersRefresh />
        </RuntimeProvider>
      ),
    },
    { path: '*', element: <NotFound /> },
  ])
}
