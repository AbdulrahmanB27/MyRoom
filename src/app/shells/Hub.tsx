import { useParams } from 'react-router-dom'
import { DOCK_WINDOW } from '@/core/desktop/dockWindow'
import { LinksProvider } from '@/core/links/LinksProvider'
import { useModules } from '@/core/registry/useModules'
import { LoadingState } from '@/design/components'
import { useExtensionController, useExtensions } from '@/features/extensions/controller'
import { AutoSync } from '@/features/syncProviders/AutoSync'
import { isDesktopOrigin } from '@/features/online/client'
import { HubModuleView } from '../views/HubModuleView'
import { NotFound } from '../views/NotFound'
import { DockShell } from './DockShell'
import { RoomShell } from './RoomShell'
import { SimpleShell } from './SimpleShell'

export function Hub({ room = false }: { room?: boolean }) {
  useExtensionController()
  const manifests = useModules()
  return (
    <LinksProvider manifests={manifests} pathPrefix={room ? '/room' : '/simple'}>
      {isDesktopOrigin() && !DOCK_WINDOW && <AutoSync />}
      {room ? (DOCK_WINDOW ? <DockShell /> : <RoomShell />) : <SimpleShell />}
    </LinksProvider>
  )
}

/** Installed modules appear after the static router is created, including on direct links. */
export function InstalledRoute() {
  const { extensionId } = useParams()
  const ready = useExtensions((state) => state.ready)
  const module = useModules().find((item) => item.category === 'extension' && item.basePath === extensionId)
  if (!ready) return <LoadingState />
  return module ? <HubModuleView module={module} /> : <NotFound inSimple />
}
