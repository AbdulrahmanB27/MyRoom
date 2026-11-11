import { registry } from '@/core/registry/registry'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import type { ModuleManifest } from '@/core/types'

/**
 * The modules the room shows, in registry order — the order 1–9 open
 * them: the hub modules the app's settings don't hide.
 */
export function useShownModules(): ModuleManifest[] {
  const appHidden = useModuleVisibility((state) => state.hiddenModules)
  return registry.getAll().filter((module) => module.supportsHub && !appHidden.includes(module.id))
}
