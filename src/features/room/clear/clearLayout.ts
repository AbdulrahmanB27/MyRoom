import {
  DASHBOARD_TARGET,
  type CardsSide,
  type ClearLayout,
  type ClearPoint,
  type DockEdge,
  type RoomBackground,
  type RoomConfig,
} from '../roomConfig'
import type { StageBox } from '../useRoomStage'

/**
 * Clear mode's pure geometry and settings: what the stored room config
 * says (defaulted and repaired), and where each glass tile sits. No React,
 * no DOM — the shell, the editor and the tests share it.
 */

export interface ClearSettings {
  background: RoomBackground
  layout: ClearLayout
  dockEdge: DockEdge
  cardsSide: CardsSide
  /** Tiles the user dragged, coordinates clamped to 0–100. */
  tiles: Record<string, ClearPoint>
}

export const CLEAR_DEFAULTS: Omit<ClearSettings, 'tiles'> = {
  background: 'room',
  layout: 'tiles',
  // The taskbar is at the bottom and the icons are hidden: the left edge is free.
  dockEdge: 'left',
  cardsSide: 'right',
}

const BACKGROUNDS: readonly RoomBackground[] = ['room', 'clear']
const LAYOUTS: readonly ClearLayout[] = ['tiles', 'dock', 'cards']
const DOCK_EDGES: readonly DockEdge[] = ['left', 'right', 'top', 'bottom']
const CARDS_SIDES: readonly CardsSide[] = ['left', 'right']

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

export const clampPercent = (value: number) => Math.min(Math.max(value, 0), 100)

/**
 * The clear-mode fields of a room config, with anything missing or
 * unknown at its default and every stored tile made safe to place: a
 * coordinate that isn't a finite number drops the tile (it falls back to
 * its hotspot), the rest are clamped onto the screen. Never throws — the
 * config may have been hand-edited, synced from an older app, or both.
 */
export function readClearSettings(config: Partial<RoomConfig> | null | undefined): ClearSettings {
  const tiles: Record<string, ClearPoint> = {}
  const stored = config?.clearTiles
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    for (const [id, point] of Object.entries(stored as Record<string, unknown>)) {
      if (!point || typeof point !== 'object') continue
      const { x, y } = point as { x?: unknown; y?: unknown }
      if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) continue
      tiles[id] = { x: clampPercent(x), y: clampPercent(y) }
    }
  }
  return {
    background: oneOf(config?.background, BACKGROUNDS, CLEAR_DEFAULTS.background),
    layout: oneOf(config?.clearLayout, LAYOUTS, CLEAR_DEFAULTS.layout),
    dockEdge: oneOf(config?.clearDockEdge, DOCK_EDGES, CLEAR_DEFAULTS.dockEdge),
    cardsSide: oneOf(config?.clearCardsSide, CARDS_SIDES, CLEAR_DEFAULTS.cardsSide),
    tiles,
  }
}

export interface BoxSize {
  width: number
  height: number
}

/** The room box a stage was measured in: the stage is centred, so its overhang is the same on both sides. */
export function boxOfStage(stage: StageBox): BoxSize {
  return { width: stage.width + 2 * stage.left, height: stage.height + 2 * stage.top }
}

/**
 * A point on the artwork (percent of the cover-cropped stage) as a
 * percent of the room box — where it is on screen. Without a measured
 * stage the two are taken to coincide.
 */
export function stageToBox(point: ClearPoint, stage: StageBox | null): ClearPoint {
  if (!stage) return point
  const box = boxOfStage(stage)
  if (box.width <= 0 || box.height <= 0) return point
  return {
    x: ((stage.left + (point.x / 100) * stage.width) / box.width) * 100,
    y: ((stage.top + (point.y / 100) * stage.height) / box.height) * 100,
  }
}

// A tile derived from a hotspot keeps clear of the screen edges.
const DERIVED_X: [number, number] = [6, 94]
const DERIVED_Y: [number, number] = [8, 92]
const clampTo = (value: number, [min, max]: [number, number]) => Math.min(Math.max(value, min), max)

/** Where a tile with no stored place and no hotspot goes: a row along the bottom, nine to a row. */
function fallbackSlot(index: number): ClearPoint {
  return { x: 8 + 10 * (index % 9), y: 90 - 12 * Math.floor(index / 9) }
}

/**
 * Every tile's centre, in percent of the room box, for these targets
 * (the dashboard clock and the shown modules): where the user dragged
 * it; else where its first hotspot sits on the illustrated room at this
 * screen size — "the tile is where the hotspot is"; else a slot along
 * the bottom (a module no hotspot maps, like Schedule on the presets).
 */
export function tilePositions(
  targets: string[],
  config: Pick<RoomConfig, 'hotspots' | 'clearTiles'>,
  stage: StageBox | null,
): Record<string, ClearPoint> {
  const { tiles } = readClearSettings(config)
  const positions: Record<string, ClearPoint> = {}
  let slots = 0
  for (const target of targets) {
    const stored = tiles[target]
    if (stored) {
      positions[target] = stored
      continue
    }
    const hotspot = config.hotspots.find((candidate) => candidate.target === target)
    if (hotspot) {
      const centre = stageToBox({ x: hotspot.x + hotspot.w / 2, y: hotspot.y + hotspot.h / 2 }, stage)
      positions[target] = { x: clampTo(centre.x, DERIVED_X), y: clampTo(centre.y, DERIVED_Y) }
      continue
    }
    positions[target] = fallbackSlot(slots++)
  }
  return positions
}

/** A keyboard nudge of a focused tile (percent of the box), kept on screen. */
export function nudge(point: ClearPoint, dx: number, dy: number): ClearPoint {
  return { x: clampPercent(point.x + dx), y: clampPercent(point.y + dy) }
}

/** The clock tile and the shown modules, in the order the room lists them (and digits open them). */
export function tileTargets(moduleIds: string[]): string[] {
  return [DASHBOARD_TARGET, ...moduleIds]
}
