import { useModules } from '@/core/registry/useModules'
import { inModuleOrder, useModuleVisibility } from '@/core/settings/moduleVisibility'
import type { ModuleManifest } from '@/core/types'

/**
 * The modules the hub shows, in the user's module order (Settings →
 * Modules; registry order until they choose one) — the order 1–9 open
 * them, and every surface that lists modules follows: the dock, tiles and
 * cards, simple mode's sidebar, Home. The hub modules the app's settings
 * don't hide.
 */
export function useShownModules(): ModuleManifest[] {
  const appHidden = useModuleVisibility((state) => state.hiddenModules)
  const order = useModuleVisibility((state) => state.moduleOrder)
  const shown = useModules().filter((module) => module.supportsHub && !appHidden.includes(module.id))
  return inModuleOrder(shown, order, (module) => module.id)
}
