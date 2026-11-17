import type { RoomModel } from './roomConfig'

/**
 * What a 3D model has to be before it can be a room
 * (docs/CUSTOM_3D_ROOM.md): the list the editor shows before a file is
 * chosen, and what the check (scene3d/modelCheck.ts, with three.js, loaded
 * only when a file is) answers one by one. Nothing here weighs anything.
 */

/** The most a room's model may weigh: it lives in the room's record as a data URL, like its pictures. */
export const MAX_MODEL_BYTES = 24 * 1024 * 1024
/** A wallpaper is drawn all day, on whatever GPU the desktop has. */
export const MAX_TRIANGLES = 500_000
export const MAX_TEXTURE = 4096

export type CheckId = 'file' | 'camera' | 'objects' | 'faces' | 'readable' | 'weight'

export interface Requirement {
  id: CheckId
  title: string
  hint: string
}

export const MODEL_REQUIREMENTS: Requirement[] = [
  {
    id: 'file',
    title: 'One .glb file',
    hint: `Everything packed into it — textures too, no Draco or Meshopt compression — up to ${MAX_MODEL_BYTES / (1024 * 1024)} MB.`,
  },
  {
    id: 'camera',
    title: 'A camera',
    hint: 'Where you stand to look at the room. The room is the 16:9 picture it takes.',
  },
  {
    id: 'objects',
    title: 'Clickable objects',
    hint: 'An object named hs_<module> for each module the room has: hs_dashboard, hs_tasks, hs_calendar…',
  },
  {
    id: 'faces',
    title: 'A face on each object',
    hint: 'A flat rectangle named face_<module>, with a UV map. The module’s widget is written on it, and the module opens on it.',
  },
  {
    id: 'readable',
    title: 'Readable from the camera',
    hint: 'Each face turned toward the camera, the right way up, inside the picture, large enough to read, nothing in front of it.',
  },
  {
    id: 'weight',
    title: 'Light enough to run all day',
    hint: `Up to ${MAX_TRIANGLES.toLocaleString('en')} triangles; textures up to ${MAX_TEXTURE} px.`,
  },
]

/** `unknown`: not looked at — something before it has to be put right first. */
export type CheckState = 'pass' | 'warn' | 'fail' | 'unknown'

export interface CheckResult {
  state: CheckState
  /** What was found, a sentence each: what is wrong and how to put it right (`fail`, `warn`), or what is worth knowing. */
  notes: { state: CheckState; text: string }[]
}

/** What a module is to the check: its id is the name its object carries. */
export interface ModelTarget {
  id: string
  name: string
  /** Hidden modules' objects are scenery for now: no one misses them. */
  shown: boolean
}

export interface ModelReport {
  checks: Record<CheckId, CheckResult>
  /** The modules it has something to click for, by name. */
  found: string[]
  /** Every requirement met: the room it makes. */
  room?: RoomModel
}

const RANK: Record<CheckState, number> = { unknown: 0, pass: 1, warn: 2, fail: 3 }

/** A report nothing has been looked at for yet, and the way to fill it: a check only ever gets worse. */
export function emptyReport(): { report: ModelReport; say: (id: CheckId, state: CheckState, note?: string) => void } {
  const blank = (): CheckResult => ({ state: 'unknown', notes: [] })
  const checks: Record<CheckId, CheckResult> = {
    file: blank(),
    camera: blank(),
    objects: blank(),
    faces: blank(),
    readable: blank(),
    weight: blank(),
  }
  return {
    report: { checks, found: [] },
    say(id, state, note) {
      const check = checks[id]
      if (RANK[state] > RANK[check.state]) check.state = state
      if (note) check.notes.push({ state, text: note })
    },
  }
}

/** Whether every requirement is met (a warning is not a failure). */
export function meetsAll(report: ModelReport): boolean {
  return Object.values(report.checks).every((check) => check.state === 'pass' || check.state === 'warn')
}
