import type { DayPhase } from '@/core/theme/daylight'
import type { WeatherKind } from '../WeatherLayer'
import type { Corner, PanelBox, ScreenQuad, StageBox } from './cameraRig'

/** What a point of the picture at rest is drawn on. */
export interface ScenePick {
  /** Where the ray from the camera at rest lands, in the scene's space. */
  point: Corner
  /** The room object it landed on, when that is one the pointer can light. */
  node: string | null
}

/** A thing in the room the pointer can be on. */
export interface SceneObject {
  /** Its node in the model: what `setHover` and `touch` take. */
  node: string
  /** The module it is (or the dashboard's target) — none for a thing that is only itself (the cat, a lamp). */
  target?: string
}

/**
 * A 3D room as the page drives it (RoomScene.tsx), whatever draws it: a
 * preset's baked scene (bakedScene.ts) or an uploaded model's
 * (modelScene.ts).
 */
export interface SceneHandle {
  setPhase(phase: DayPhase): void
  setWeather(kind: WeatherKind | undefined): void
  /** The picture's 16:9 box in the canvas, in CSS pixels: the camera draws the part the canvas shows. */
  setView(stage: StageBox, width: number, height: number): void
  /** The pointer over the room, -1 to 1 across and down. */
  setPointer(x: number, y: number): void
  /** Go up to a module's face and stop in front of it — or, with none (or a module that has no face), back to rest. */
  setFocus(target: string | null): void
  /** The modules that have a face. */
  faces: string[]
  /** Where a module's panel lies on the canvas once the camera is in front of its face. */
  panelBox(target: string): PanelBox | null
  /** Where a face is drawn now: its widget's card, or the part its panel covers. Null while any corner is behind the camera. */
  quad(target: string, part: 'card' | 'panel'): ScreenQuad | null
  /** The camera stands still in front of this module's face: its panel lies square on the screen. */
  settledOn(target: string): boolean
  /** The object drawn at a point of the canvas (CSS px) — the modules' objects and whatever else answers a click. */
  objectAt(x: number, y: number): SceneObject | null
  /** Brighten an object (the pointer is on it), or none. */
  setHover(node: string | null): void
  /** An object that is no module's was clicked: it does its thing (the cat looks up, a lamp goes out). True when it did. */
  touch(node: string): boolean
  setStill(still: boolean): void
  setRunning(running: boolean): void
  /** What a point of the picture at rest (percent) is drawn on. */
  pick(xPercent: number, yPercent: number): ScenePick
  /** Where a point of the scene is drawn now: percent of the picture, and how much nearer than at rest. */
  project(point: Corner): { x: number; y: number; scale: number }
  /** Frames drawn and the milliseconds they took, for measuring (docs/DEVELOPING.md). */
  stats: { frames: number; ms: number; calls: number }
  dispose(): void
}

export type { Corner, PanelBox, ScreenQuad, StageBox }
