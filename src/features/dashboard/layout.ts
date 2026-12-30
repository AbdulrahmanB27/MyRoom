import { inModuleOrder } from '@/core/settings/moduleVisibility'
import type { ModuleManifest } from '@/core/types'

export interface WidgetLayout {
  order: string[]
  pinned: string[]
  wide: string[]
  hideNumbers: boolean
}

export interface DashboardLayout extends WidgetLayout {
  insightsCollapsed: boolean
  widgetsCollapsed: boolean
}

export function readLayout(raw: Record<string, unknown> = {}): DashboardLayout {
  const ids = (value: unknown) => Array.isArray(value)
    ? [...new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0))]
    : []
  return {
    pinned: ids(raw.pinned),
    wide: ids(raw.wide),
    order: ids(raw.order),
    hideNumbers: raw.hideNumbers === true,
    insightsCollapsed: raw.insightsCollapsed === true,
    widgetsCollapsed: raw.widgetsCollapsed === true,
  }
}

type Slot = { module: Pick<ModuleManifest, 'id' | 'category' | 'capabilities'> }

/** Start with the day's planner modules, then two extension shortcuts. An explicit module order always wins. */
export function homeOrder<T extends Slot>(items: T[], moduleOrder: string[]): T[] {
  const priority = items.filter(({ module }) => module.capabilities?.sync)
  const tools = items.filter(({ module }) => module.category === 'extension').slice(0, 2)
  const id = (item: T) => item.module.id
  return inModuleOrder(items, moduleOrder.length ? moduleOrder : [...priority, ...tools].map(id), id)
}

export function widgetGroups<T extends Slot>(items: T[], layout: WidgetLayout) {
  const id = (item: T) => item.module.id
  const pins = new Set(layout.pinned)
  return {
    pinned: inModuleOrder(items.filter((item) => pins.has(id(item))), layout.pinned, id),
    regular: inModuleOrder(items.filter((item) => !pins.has(id(item))), layout.order, id),
  }
}

/** Reorder the visible slots without dropping preferences for hidden or disabled modules. */
export function reorderVisible(saved: string[], moved: string[]): string[] {
  const visible = new Set(moved)
  let index = 0
  const kept = saved.map((id) => visible.has(id) ? moved[index++] : id)
  return [...kept, ...moved.slice(index)]
}

export function toggleId(list: string[], id: string) {
  return list.includes(id) ? list.filter((v) => v !== id) : [...list, id]
}

/** Two charts (34rem) and two small cards (24rem) separated by a 1.5rem gutter. */
export const fitsColumns = (width: number) => width >= 952
