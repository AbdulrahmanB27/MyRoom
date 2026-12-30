import { createSettingsService } from '@/core/settings/settingsService'
import { randomUUID } from '@/core/utils/uuid'
import type { DayPhase } from '@/core/theme/daylight'
import type { StorageInterface } from '@/core/types'
import type { RoomFace } from './faces'

/** What a hotspot opens: a module overlay or the widget dashboard. */
export type HotspotTarget = string

/** One point of a shaped hotspot's outline, in percent of the room area. */
export interface QuadPoint {
  x: number
  y: number
}

/** Corners in TL, TR, BR, BL order. */
export type Quad = [QuadPoint, QuadPoint, QuadPoint, QuadPoint]

/** Region on the wallpaper, in percent of the room area (0–100). */
export interface RoomHotspot {
  id: string
  target: HotspotTarget
  x: number
  y: number
  w: number
  h: number
  /**
   * A shaped region, for objects that aren't upright rectangles (a poster
   * at an angle, a lamp, a shelf's run): an outline of three or more
   * points, in order round the shape. When set, the region IS this
   * polygon and x/y/w/h always hold its bounding box (kept in sync on
   * every edit, polygon.ts) so the box's readers — the clock, overlay
   * origins, clear mode's tiles, editor chrome — keep working unchanged.
   * Absent = plain rectangle.
   */
  points?: QuadPoint[]
  /**
   * The four free corners shaped hotspots had before `points`: still read
   * (as a four-point outline) where `points` is absent, never written —
   * an edit writes `points` and drops this.
   */
  quad?: Quad
}

/**
 * A hotspot's centre, as the `data-room-anchor` its elements carry: in a
 * 3D room they ride at the depth of what that point of the picture shows
 * (scene3d/RoomScene.tsx). Nothing reads it in a flat one.
 */
export function anchorOf(hotspot: Pick<RoomHotspot, 'x' | 'y' | 'w' | 'h'>): string {
  return `${hotspot.x + hotspot.w / 2},${hotspot.y + hotspot.h / 2}`
}

/**
 * What fills the screen behind the modules: the illustrated room, or
 * nothing of MyRoom's own — clear mode, where the desktop's own wallpaper
 * shows behind glass tiles, a dock or widget cards (docs/NAVIGATION_MODEL.md).
 */
export type RoomBackground = 'room' | 'clear'
/** How clear mode lays the modules out. */
export type ClearLayout = 'tiles' | 'dock' | 'cards'
export type DockEdge = 'left' | 'right' | 'top' | 'bottom'
/** Clear mode's glass: light or dark with the app's appearance, or neutral — clear and colourless in both. */
export type ClearGlass = 'theme' | 'neutral'
/** Where widget cards go: stacked down a side, or free — each card where it was dragged. */
export type CardsSide = 'left' | 'right' | 'free'
/** The side a stack of cards runs down. */
export type CardsStack = 'left' | 'right'
/**
 * More than one monitor (the desktop app's wallpaper): every screen shows
 * the same widget cards, or each screen keeps its own.
 */
export type ClearScreens = 'same' | 'each'
/**
 * A point in percent (0–100). A tile's is its centre, as a share of the
 * room box (inside the wallpaper frame's padding). A free card's is the
 * share of the room's spare width to its left and spare height above it
 * — 0 flush with the left or top, 100 flush with the right or bottom — so
 * no card is ever off screen, whatever its size or the screen's.
 */
export interface ClearPoint {
  x: number
  y: number
}

/** One screen's own widget cards (`clearScreenCards`). */
export interface ClearScreenCards {
  side: CardsSide
  /** Free only: the side the cards not placed yet stack on — where they were when Free was picked. */
  stack?: CardsStack
  /** Card ids in their order: the modules' ids, and `dashboard` for the clock card. */
  order: string[]
  /** Cards this screen doesn't show. */
  hidden: string[]
  /** Free: each card the user placed. */
  points: Record<string, ClearPoint>
}

/** `wallpaperId` of a room that is the user's own 3D model (`customRoom`). */
export const CUSTOM_3D = 'custom-3d'

/**
 * A 3D room of the user's own: a model that passed the editor's check
 * (docs/CUSTOM_3D_ROOM.md), and what the check measured from its camera
 * at rest — all a room needs where the model itself can't be drawn.
 */
export interface RoomModel {
  /** This upload's own id: a model uploaded again is another room, whatever its size or name. */
  id: string
  /** The file's name, for the editor. */
  name: string
  /** Opt-in for the imported model's room controls. */
  controls?: 'menu'
  /** The model: a .glb, as a data URL. */
  model: string
  /** The room from its camera at each hour: what shows until it is drawn, in the editor, and where it can't be. */
  posters: Record<DayPhase, string>
  /** Each module's object as the camera sees it: the keyboard's way to it, and where its panel opens from. */
  hotspots: RoomHotspot[]
  /** Each module's face (./faces): where its widget is written. */
  faces: Record<string, RoomFace>
}

export interface RoomConfig {
  /** Cap ambient drawing and reduce texture memory in 3D rooms. */
  ecoMode?: boolean
  /** Preset id, 'custom' when the user supplied their own image, or CUSTOM_3D for their own 3D model. */
  wallpaperId: string
  /** Data URL of the user-supplied wallpaper (only when wallpaperId === 'custom'). */
  customWallpaper?: string
  /** Aspect ratio of the custom wallpaper, measured at upload time. */
  customAspect?: number
  /** Custom wallpapers can be still images or looping videos. */
  customKind?: 'image' | 'video'
  /**
   * The wallpaper follows the clock: presets swap to their day/dusk/night
   * art, customs use per-phase variants below or an ambient tint.
   */
  followDaylight: boolean
  /**
   * The hour the wallpaper keeps when it doesn't follow the clock (the
   * editor's Set time of day), shown the same way as that hour would be.
   * Unset = the art's base image, untinted, as a room that turned the old
   * Time of day toggle off has always shown it.
   */
  fixedPhase?: DayPhase
  /**
   * Optional per-phase custom art (same room, different hour): data URLs,
   * each an image or a video — its own MIME type says which.
   */
  customByPhase?: { day?: string; dusk?: string; night?: string }
  /** The user's own 3D room (shown when wallpaperId === CUSTOM_3D); kept while another wallpaper shows. */
  customRoom?: RoomModel
  hotspots: RoomHotspot[]
  /** Faint outlines on interactive regions even without hover. */
  showHints: boolean
  /** Live clock centered in the dashboard (monitor) hotspot. Default on. */
  showClock?: boolean
  /**
   * Ambient weather: a fixed condition, or 'auto' following the real
   * local weather (Open-Meteo, keyless) at the coordinates below.
   * Unset = the wallpaper's own default (none of the presets has one).
   * Lives inside preset window regions; sparse full-scene on customs.
   */
  weatherMode?: WeatherMode
  weatherLat?: number
  weatherLon?: number
  /*
   * Clear mode. Flat optional fields — `updateScoped` merges shallowly, so
   * a partial write never clobbers a sibling — read through
   * readClearSettings (clear/clearLayout.ts), which defaults and repairs
   * them. Unset = the illustrated room, exactly as before. Switching
   * background never touches the room's own fields above, so switching
   * back restores the room as it was.
   */
  background?: RoomBackground
  clearLayout?: ClearLayout
  clearDockEdge?: DockEdge
  /** The dock slides out of sight until the pointer reaches its edge, like an auto-hiding taskbar. */
  clearDockAutoHide?: boolean
  clearGlass?: ClearGlass
  /** Only the tiles the user dragged, by target id; the rest sit where their hotspots are. */
  clearTiles?: Record<string, ClearPoint>
  /*
   * The widget cards every screen shows — the same fields as one entry of
   * `clearScreenCards`, flat for the same reason as the rest, but no
   * `hidden`: hiding a module everywhere is Settings → Modules' job.
   */
  clearCardsSide?: CardsSide
  clearCardsStack?: CardsStack
  /** Cards not in it (a module shown later) follow, in module order. */
  clearCardOrder?: string[]
  clearCardPoints?: Record<string, ClearPoint>
  /** Unset = the same cards on every screen. */
  clearScreens?: ClearScreens
  /**
   * Each screen's own cards, by the monitor key the desktop app tells its
   * page (`monitorKey` in core/desktop/hostProperties). Only read with
   * `clearScreens: 'each'`; a screen without an entry shows the cards above
   * until its first change, which starts it as a copy of them.
   */
  clearScreenCards?: Record<string, ClearScreenCards>
}

export type WeatherMode = 'off' | 'rain' | 'snow' | 'thunder' | 'cloudy' | 'sunny' | 'auto'

export const DASHBOARD_TARGET = 'dashboard'
const ROOM_SCOPE = 'room'

export function newHotspotId(): string {
  return randomUUID()
}

/**
 * `fresh` is the room before anything has been saved (a new install);
 * once any field is stored, the stored fields go over `defaults`.
 */
export function createRoomConfigService(storage: StorageInterface, defaults: RoomConfig, fresh: RoomConfig = defaults) {
  const settings = createSettingsService(storage)
  return {
    async load(): Promise<RoomConfig> {
      const stored = await settings.getScoped(ROOM_SCOPE, {})
      return (Object.keys(stored).length > 0 ? { ...defaults, ...stored } : { ...fresh }) as RoomConfig
    },
    async save(config: RoomConfig): Promise<void> {
      await settings.updateScoped(ROOM_SCOPE, config as unknown as Record<string, unknown>)
    },
    /**
     * Write some fields, keep the rest. Never pass `undefined` to clear a
     * field — the companion's JSON drops the key and the old value stays;
     * write the empty value instead (e.g. `clearTiles: {}`).
     */
    async update(patch: Partial<RoomConfig>): Promise<void> {
      // The first write to a fresh room stores the room it was showing, or
      // the next read would put this one field over `defaults` instead. The
      // read and the write share a turn: two quick first changes would both
      // see a fresh room, and the second would put `fresh` over the first.
      await settings.changeScoped(
        ROOM_SCOPE,
        {},
        (stored) => (Object.keys(stored).length > 0 ? patch : { ...fresh, ...patch }) as Record<string, unknown>,
      )
    },
  }
}
