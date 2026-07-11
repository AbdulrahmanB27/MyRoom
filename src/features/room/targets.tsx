import { LayoutGrid } from 'lucide-react'
import { registry } from '@/core/registry/registry'
import { DASHBOARD_TARGET } from './roomConfig'
import type { IconComponent } from '@/core/types'

export interface RoomTarget {
  id: string
  name: string
  icon: IconComponent
  accent: string
}

/** Everything a hotspot can open: the widget dashboard or any hub module. */
export function getRoomTargets(): RoomTarget[] {
  return [
    { id: DASHBOARD_TARGET, name: 'Dashboard', icon: LayoutGrid, accent: 'var(--color-room-glow)' },
    ...registry
      .getAll()
      .filter((module) => module.supportsHub)
      .map((module) => ({
        id: module.id,
        name: module.name,
        icon: module.icon,
        accent: module.accentColor,
      })),
  ]
}

export function getRoomTarget(id: string): RoomTarget | undefined {
  return getRoomTargets().find((target) => target.id === id)
}
