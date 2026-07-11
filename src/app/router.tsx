import { createBrowserRouter } from 'react-router-dom'
import '@/modules'
import { registry } from '@/core/registry/registry'
import { RuntimeProvider } from '@/core/runtime/RuntimeProvider'
import { HubIndexRedirect } from './HubIndexRedirect'
import { RoomShell } from './shells/RoomShell'
import { SimpleShell } from './shells/SimpleShell'
import { StandaloneShell } from './shells/StandaloneShell'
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

  return createBrowserRouter([
    { path: '/', element: <HubIndexRedirect /> },
    {
      path: '/room',
      element: (
        <RuntimeProvider shell="room">
          <RoomShell />
        </RuntimeProvider>
      ),
    },
    {
      path: '/simple',
      element: (
        <RuntimeProvider shell="simple">
          <SimpleShell />
        </RuntimeProvider>
      ),
      children: [
        { index: true, element: <Dashboard /> },
        ...modules
          .filter((module) => module.supportsHub)
          .map((module) => ({
            path: `${module.basePath}/*`,
            element: <HubModuleView module={module} />,
          })),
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
