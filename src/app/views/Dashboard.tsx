import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import type { ModuleManifest } from '@/core/types'
import { HubDashboard } from '@/features/dashboard/HubDashboard'

/**
 * Simple-mode home: the hub's dashboard (src/features/dashboard), in the
 * shell's page column — the same one the room opens over its wallpaper.
 * Quick add lives in the shell (the sidebar, a phone's floating button),
 * so the page keeps no button of its own.
 */
export function Dashboard() {
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const shown = (module: ModuleManifest) => !hidden.includes(module.id)
  return <HubDashboard pathPrefix="/simple" shown={shown} />
}
