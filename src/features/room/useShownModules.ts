import { registry } from '@/core/registry/registry'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { useWeOverrides } from '@/core/we/weOverrides'
import type { ModuleManifest } from '@/core/types'

/**
 * The modules the room shows, in registry order — the order 1–9 open
 * them: hub modules the app's settings don't hide and Wallpaper Engine's
 * panel doesn't either.
 */
export function useShownModules(): ModuleManifest[] {
  const appHidden = useModuleVisibility((state) => state.hiddenModules)
  const weHidden = useWeOverrides((state) => state.hiddenModules)
  return registry
    .getAll()
    .filter((module) => module.supportsHub && !appHidden.includes(module.id) && !weHidden.includes(module.id))
}
