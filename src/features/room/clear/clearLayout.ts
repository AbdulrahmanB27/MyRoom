import {
  DASHBOARD_TARGET,
  type CardsSide,
  type CardsStack,
  type ClearGlass,
  type ClearLayout,
  type ClearPoint,
  type ClearScreenCards,
  type ClearScreens,
  type DockEdge,
  type RoomBackground,
  type RoomConfig,
} from '../roomConfig'
import type { StageBox } from '../useRoomStage'

/**
 * Clear mode's pure geometry and settings: what the stored room config
 * says (defaulted and repaired), where each glass tile sits, and which
 * widget cards a screen shows, in what order and where. No React, no
 * DOM — the shell, the editor and the tests share it.
 */

/** One screen's widget cards as the room lays them out: every field there, the stack's side worked out. */
export interface CardLayout extends ClearScreenCards {
  /** The side the stack runs down: the side itself — or, in Free, where the cards not placed yet stack. */
  stack: CardsStack
}

export interface ClearSettings {
  background: RoomBackground
  layout: ClearLayout
  dockEdge: DockEdge
  dockAutoHide: boolean
  glass: ClearGlass
  /** Tiles the user dragged, coordinates clamped to 0–100. */
  tiles: Record<string, ClearPoint>
  /** The cards every screen shows — with each screen its own, every screen that has none of its own. Hides none. */
  cards: CardLayout
  screens: ClearScreens
  /** Each screen's own cards, by monitor key. */
  screenCards: Record<string, CardLayout>
}

export const CLEAR_DEFAULTS: {
  background: RoomBackground
  layout: ClearLayout
  dockEdge: DockEdge
  cardsSide: CardsStack
  screens: ClearScreens
} = {
  background: 'room',
  layout: 'tiles',
  // The taskbar is at the bottom and the icons are hidden: the left edge is free.
  dockEdge: 'left',
  cardsSide: 'right',
  // Today's behaviour, and what one monitor needs: every screen alike.
  screens: 'same',
}

const BACKGROUNDS: readonly RoomBackground[] = ['room', 'clear']
const LAYOUTS: readonly ClearLayout[] = ['tiles', 'dock', 'cards']
const DOCK_EDGES: readonly DockEdge[] = ['left', 'right', 'top', 'bottom']
const GLASSES: readonly ClearGlass[] = ['theme', 'neutral']
const CARDS_SIDES: readonly CardsSide[] = ['left', 'right', 'free']
const STACKS: readonly CardsStack[] = ['left', 'right']
const SCREENS: readonly ClearScreens[] = ['same', 'each']

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

export const clampPercent = (value: number) => Math.min(Math.max(value, 0), 100)

/** Stored points made safe to place: one that isn't two finite numbers is dropped, the rest clamped to 0–100. */
function readPoints(stored: unknown): Record<string, ClearPoint> {
  const points: Record<string, ClearPoint> = {}
  if (!isRecord(stored)) return points
  for (const [id, point] of Object.entries(stored)) {
    if (!isRecord(point)) continue
    const { x, y } = point
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) continue
    points[id] = { x: clampPercent(x), y: clampPercent(y) }
  }
  return points
}

/** A stored list of card ids: strings only, each once. */
function readIds(stored: unknown): string[] {
  if (!Array.isArray(stored)) return []
  return [...new Set(stored.filter((id): id is string => typeof id === 'string' && id !== ''))]
}

/** Stored cards made safe: a field missing or broken is `fallback`'s (but nothing is hidden by default). */
function readCards(stored: Record<string, unknown>, fallback: CardLayout): CardLayout {
  const side = oneOf(stored.side, CARDS_SIDES, fallback.side)
  return {
    side,
    stack: side === 'free' ? oneOf(stored.stack, STACKS, fallback.stack) : side,
    order: Array.isArray(stored.order) ? readIds(stored.order) : fallback.order,
    hidden: readIds(stored.hidden),
    points: isRecord(stored.points) ? readPoints(stored.points) : fallback.points,
  }
}

/**
 * The clear-mode fields of a room config, with anything missing or
 * unknown at its default and everything stored made safe to use: a tile
 * or card point that isn't two finite numbers is dropped (the tile falls
 * back to its hotspot, the card to its stack), the rest are clamped onto
 * the screen; a screen's own cards missing a field take the shared
 * cards'. Never throws — the config may have been hand-edited, synced
 * from an older app, or both.
 */
export function readClearSettings(config: Partial<RoomConfig> | null | undefined): ClearSettings {
  const cards = readCards(
    {
      side: config?.clearCardsSide,
      stack: config?.clearCardsStack,
      order: config?.clearCardOrder,
      points: config?.clearCardPoints,
    },
    { side: CLEAR_DEFAULTS.cardsSide, stack: CLEAR_DEFAULTS.cardsSide, order: [], hidden: [], points: {} },
  )
  const screenCards: Record<string, CardLayout> = {}
  const storedScreens = config?.clearScreenCards
  if (isRecord(storedScreens)) {
    for (const [monitor, entry] of Object.entries(storedScreens)) {
      if (monitor && isRecord(entry)) screenCards[monitor] = readCards(entry, cards)
    }
  }
  return {
    background: oneOf(config?.background, BACKGROUNDS, CLEAR_DEFAULTS.background),
    layout: oneOf(config?.clearLayout, LAYOUTS, CLEAR_DEFAULTS.layout),
    dockEdge: oneOf(config?.clearDockEdge, DOCK_EDGES, CLEAR_DEFAULTS.dockEdge),
    dockAutoHide: config?.clearDockAutoHide === true,
    glass: oneOf(config?.clearGlass, GLASSES, 'theme'),
    tiles: readPoints(config?.clearTiles),
    cards,
    screens: oneOf(config?.clearScreens, SCREENS, CLEAR_DEFAULTS.screens),
    screenCards,
  }
}

/**
 * The widget cards of the screen this page is on — `monitor` is its key
 * when the desktop app said which (never in a browser tab, Wallpaper
 * Engine or the app's window): that screen's own when each screen has its
 * own and it has some, otherwise the cards every screen shares.
 */
export function screenCards(settings: ClearSettings, monitor: string | undefined): CardLayout {
  const own = monitor && Object.hasOwn(settings.screenCards, monitor) ? settings.screenCards[monitor] : undefined
  return settings.screens === 'each' && own ? own : settings.cards
}

/**
 * The cards to show, in order, out of the cards there are now (the clock
 * card and the shown modules, in module order — see tileTargets): those
 * the stored order names first, as it orders them; then the rest — a
 * module shown since, or new — in module order. Hidden ones are left out.
 */
export function cardOrder(cards: string[], order: string[], hidden: string[] = []): string[] {
  const unplaced = new Set(cards.filter((id) => !hidden.includes(id)))
  // `delete` answers whether it was there: names that aren't cards (any more), or twice, drop out.
  const ordered = order.filter((id) => unplaced.delete(id))
  return [...ordered, ...cards.filter((id) => unplaced.has(id))]
}

/** `cards` with a new side. Picking Free keeps the side they were stacked on, for the cards not placed yet. */
export function withCardsSide(cards: CardLayout, side: CardsSide): CardLayout {
  return { ...cards, side, stack: side === 'free' ? cards.stack : side }
}

/**
 * The config change that applies `change` to this screen's cards and
 * writes them where they belong: this screen's own when each screen has
 * its own (its first change starts it as a copy of the shared cards),
 * otherwise the cards every screen shares.
 */
export function cardsPatch(
  config: Partial<RoomConfig> | null | undefined,
  monitor: string | undefined,
  change: (cards: CardLayout) => CardLayout,
): Partial<RoomConfig> {
  const settings = readClearSettings(config)
  const next = change(screenCards(settings, monitor))
  if (settings.screens === 'each' && monitor) return { clearScreenCards: { ...settings.screenCards, [monitor]: next } }
  return {
    clearCardsSide: next.side,
    clearCardsStack: next.stack,
    clearCardOrder: next.order,
    clearCardPoints: next.points,
  }
}

/**
 * The screens' own cards an editor on `monitor` saves: its own screen's
 * from its draft, every other screen's as stored now — another screen's
 * editor may have saved since this one opened, and saving the whole draft
 * would put that screen back the way it was.
 */
export function screenCardsToSave(
  draft: Partial<RoomConfig>,
  latest: Partial<RoomConfig> | null | undefined,
  monitor: string | undefined,
): Record<string, ClearScreenCards> {
  const stored = readClearSettings(latest).screenCards
  const drafted = readClearSettings(draft).screenCards
  return monitor && Object.hasOwn(drafted, monitor) ? { ...stored, [monitor]: drafted[monitor] } : stored
}

/** A rectangle on screen, in CSS pixels. */
export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/**
 * The point (see ClearPoint) of a free card laid out at `card` inside the
 * cards' `area`: how far along its spare width and spare height it sits,
 * clamped so the whole card stays inside. For a card being dragged, and
 * for one never dragged — where it sits in the stack is where it starts.
 */
export function freePoint(card: Rect, area: Rect): ClearPoint {
  const share = (offset: number, spare: number) => (spare > 0 ? clampPercent((offset / spare) * 100) : 0)
  return {
    x: share(card.left - area.left, area.width - card.width),
    y: share(card.top - area.top, area.height - card.height),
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

/** A keyboard nudge of a focused tile or free card (percent), kept on screen. */
export function nudge(point: ClearPoint, dx: number, dy: number): ClearPoint {
  return { x: clampPercent(point.x + dx), y: clampPercent(point.y + dy) }
}

/**
 * The clock and the shown modules in module order — the order the digits
 * open them, the tiles' and the dock's order, and the cards' until they
 * are reordered.
 */
export function tileTargets(moduleIds: string[]): string[] {
  return [DASHBOARD_TARGET, ...moduleIds]
}
