import { create } from 'zustand'
import { registry } from '../registry/registry'
import { useAppSettingsMirror } from './settingsService'
import type { AppSettings, StorageInterface } from '../types'

/**
 * Which modules the hub currently shows, and in what order. Mirrors the
 * persisted `AppSettings.hiddenModules` and `moduleOrder` so every hub
 * surface (nav, hotspots, widgets, search, quick add) filters and orders
 * synchronously. Hiding is presentation only: routes stay mounted (deep
 * links keep working), data is untouched, and standalone pages are never
 * affected. So is the order.
 */
interface ModuleVisibilityState {
  hiddenModules: string[]
  /** The user's order (Settings → Modules); empty = registry order. */
  moduleOrder: string[]
  setHiddenModules: (ids: string[]) => void
  setModuleOrder: (ids: string[]) => void
}

export const useModuleVisibility = create<ModuleVisibilityState>((set) => ({
  hiddenModules: [],
  moduleOrder: [],
  setHiddenModules: (ids) => set({ hiddenModules: ids }),
  setModuleOrder: (ids) => set({ moduleOrder: ids }),
}))

/**
 * `items` (in registry order) in the user's module order: those `order`
 * names first, as it orders them; then the rest — a module added since,
 * or never placed — in registry order. Ids `order` names that aren't
 * among `items` (a module gone, hidden, not on this surface), or names
 * twice, are passed over.
 */
export function inModuleOrder<T>(items: readonly T[], order: readonly string[], idOf: (item: T) => string): T[] {
  const rank = new Map<string, number>()
  for (const id of order) if (!rank.has(id)) rank.set(id, rank.size)
  const placed = items.filter((item) => rank.has(idOf(item)))
  placed.sort((a, b) => rank.get(idOf(a))! - rank.get(idOf(b))!)
  return [...placed, ...items.filter((item) => !rank.has(idOf(item)))]
}

/**
 * The list every hub surface actually filters by: modules the user hid,
 * plus default-off modules (`defaultEnabled: false`) the user hasn't
 * opted into via `shownModules`.
 */
export function effectiveHiddenModules(
  settings: Pick<AppSettings, 'hiddenModules' | 'shownModules'>,
  manifests: { id: string; defaultEnabled?: boolean }[],
): string[] {
  const hidden = new Set(settings.hiddenModules ?? [])
  const shown = new Set(settings.shownModules ?? [])
  for (const manifest of manifests) {
    if (manifest.defaultEnabled === false && !shown.has(manifest.id)) hidden.add(manifest.id)
  }
  return [...hidden]
}

const applyVisibility = (settings: AppSettings) => {
  const { setHiddenModules, setModuleOrder } = useModuleVisibility.getState()
  setHiddenModules(effectiveHiddenModules(settings, registry.getAll()))
  setModuleOrder(Array.isArray(settings.moduleOrder) ? settings.moduleOrder.filter((id) => typeof id === 'string') : [])
}

/** Mirrors the persisted list (and follows changes from sibling windows); mounted by RuntimeProvider. */
export function useModuleVisibilityController(storage: StorageInterface): void {
  useAppSettingsMirror(storage, applyVisibility)
}
