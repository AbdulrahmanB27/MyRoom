import { Mesh, Raycaster, Vector3, type Material, type Object3D } from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { DayPhase } from '@/core/theme/daylight'
import { randomUUID } from '@/core/utils/uuid'
import type { FacePoint, RoomFace } from '../faces'
import {
  emptyReport,
  MAX_MODEL_BYTES,
  MAX_TEXTURE,
  MAX_TRIANGLES,
  meetsAll,
  type ModelReport,
  type ModelTarget,
} from '../modelRequirements'
import { DASHBOARD_TARGET, type RoomHotspot } from '../roomConfig'
import type { Corner } from './cameraRig'
import { glbProblems, readGlbJson } from './glbFile'
import { partOf, readRoomModel } from './modelRoom'
import { createModelScene, type ModelSceneHandle } from './modelScene'

/**
 * Is this model a room? Every requirement of docs/CUSTOM_3D_ROOM.md,
 * looked at in turn and answered in words someone can act on — and, when
 * all are met, the room it makes: the model, pictures of it from its
 * camera at each hour, and where each module's object and face are in
 * those pictures. The room is measured as it will be shown: drawn once,
 * here, from its own camera.
 */

/** The picture the check takes: the room's still, and what its percentages are of. */
const WIDTH = 1600
const HEIGHT = 900
/** A face's size is given as it is on a picture this wide (./faces): its text is true to size there. */
const DESIGN_WIDTH = 1920

/** The least of the picture a face may take and still be read, percent: a widget's sheet, and the monitor's screen (it shows more). */
const LEAST = { sheet: { w: 6, h: 9 }, screen: { w: 10, h: 11 } }
/** How far a face may lean from upright in the picture, degrees. */
const MOST_LEAN = 30
/** A face seen at more than about 72° off square is a sliver. */
const LEAST_FACING = 0.3

const megabytes = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1)
const weight = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${megabytes(bytes)} MB`)
const number = (value: number) => value.toLocaleString('en')

function list(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '')
}

function dataUrlOf(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('unreadable'))
    reader.readAsDataURL(blob)
  })
}

/** How light each shade of a picture's pixels is (sRGB to linear). */
const LIGHT = Array.from({ length: 256 }, (_, shade) => {
  const value = shade / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
})
/** The widgets' inks, as light as they are: dark on paper, light on a screen (the tokens in styles/index.css). */
const INK = { dark: 0.019, light: 0.9 }
/** A surface darker than this reads better written on in light. */
const DARK_BELOW = Math.sqrt((INK.dark + 0.05) * (INK.light + 0.05)) - 0.05
/** The picture, small, for reading how light a face's surface is. */
const PROBE = { width: 480, height: 270 }

/**
 * How light the surface is inside a quad of the picture (percent): on the
 * whole, and at its darkest and lightest tenth — its middle part only, clear
 * of the frame round it.
 */
function surfaceOf(pixels: ImageData, quad: { x: number; y: number }[]): { mean: number; low: number; high: number } | null {
  const cx = quad.reduce((sum, point) => sum + point.x, 0) / 4
  const cy = quad.reduce((sum, point) => sum + point.y, 0) / 4
  const inner = quad.map((point) => ({
    x: ((cx + (point.x - cx) * 0.7) / 100) * pixels.width,
    y: ((cy + (point.y - cy) * 0.7) / 100) * pixels.height,
  }))
  const inside = (x: number, y: number) =>
    inner.every((a, index) => {
      const b = inner[(index + 1) % 4]
      return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0
    })
  const values: number[] = []
  const x0 = Math.max(0, Math.floor(Math.min(...inner.map((point) => point.x))))
  const x1 = Math.min(pixels.width - 1, Math.ceil(Math.max(...inner.map((point) => point.x))))
  const y0 = Math.max(0, Math.floor(Math.min(...inner.map((point) => point.y))))
  const y1 = Math.min(pixels.height - 1, Math.ceil(Math.max(...inner.map((point) => point.y))))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!inside(x + 0.5, y + 0.5)) continue
      const at = (y * pixels.width + x) * 4
      values.push(0.2126 * LIGHT[pixels.data[at]] + 0.7152 * LIGHT[pixels.data[at + 1]] + 0.0722 * LIGHT[pixels.data[at + 2]])
    }
  }
  if (values.length === 0) return null
  values.sort((a, b) => a - b)
  return {
    mean: values.reduce((sum, value) => sum + value, 0) / values.length,
    low: values[Math.floor(values.length * 0.1)],
    high: values[Math.floor(values.length * 0.9)],
  }
}

/** What an object is called, for saying it is in the way. */
function nameOf(object: Object3D): string {
  for (let node: Object3D | null = object; node; node = node.parent) if (node.name) return node.name
  return 'something'
}

function within(ancestor: Object3D, object: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) if (node === ancestor) return true
  return false
}

function drawn(object: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) if (!node.visible) return false
  return true
}

/** Glass in front of a sheet hides nothing. */
function seeThrough(object: Object3D): boolean {
  if (!(object instanceof Mesh)) return true
  const materials = (Array.isArray(object.material) ? object.material : [object.material]) as (Material & { transmission?: number })[]
  return materials.every((material) => material.transparent || material.opacity < 1 || (material.transmission ?? 0) > 0)
}

export async function checkRoomModel(file: File, targets: ModelTarget[]): Promise<ModelReport> {
  const { report, say } = emptyReport()

  // ---- one .glb file -----------------------------------------------------------------
  if (!/\.glb$/i.test(file.name)) {
    say(
      'file',
      'fail',
      /\.gltf$/i.test(file.name)
        ? 'A .gltf keeps its parts in separate files: export it as glTF Binary (.glb) instead.'
        : `“${file.name}” is not a .glb file. Export the room as glTF Binary (.glb).`,
    )
    return report
  }
  if (file.size > MAX_MODEL_BYTES) {
    say(
      'file',
      'fail',
      `It weighs ${megabytes(file.size)} MB; a room can be up to ${megabytes(MAX_MODEL_BYTES)} MB. Smaller textures are the usual way down.`,
    )
    return report
  }
  const bytes = await file.arrayBuffer()
  const json = readGlbJson(bytes)
  const problems = typeof json === 'string' ? [json] : glbProblems(json)
  if (problems.length > 0) {
    for (const problem of problems) say('file', 'fail', problem)
    return report
  }
  let gltf: GLTF
  try {
    gltf = await new GLTFLoader().parseAsync(bytes, '')
  } catch (error) {
    say('file', 'fail', `It could not be read (${error instanceof Error ? error.message : 'unknown error'}).`)
    return report
  }
  say('file', 'pass', `${file.name}, ${weight(file.size)}.`)
  const parts = readRoomModel(gltf)

  // ---- a camera ----------------------------------------------------------------------
  if (!parts.camera) {
    say(
      'camera',
      'fail',
      gltf.cameras.length > 0
        ? 'Its camera is orthographic: a room is seen through a perspective camera.'
        : 'It has no camera. Add one where you would stand to look at the room, and include cameras when exporting (Blender: Include → Cameras).',
    )
  } else {
    say('camera', 'pass')
    if (gltf.cameras.length > 1) say('camera', 'pass', `It has ${gltf.cameras.length} cameras: the first is where you stand.`)
    const vfov = Math.round(parts.camera.vfov)
    if (vfov < 15 || vfov > 90) {
      say('camera', 'warn', `It sees ${vfov}° from top to bottom: between 25° and 60° looks like standing in a room.`)
    }
  }

  // ---- clickable objects ---------------------------------------------------------------
  const known = new Map(targets.map((target) => [target.id, target]))
  const strays = new Set<string>()
  parts.root.traverse((object) => {
    const part = partOf(object.name)
    if (part && !known.has(part.target)) strays.add(object.name)
  })
  const found = targets.filter((target) => parts.objects.has(target.id) || parts.faces.has(target.id))
  report.found = found.map((target) => target.name)
  if (found.length === 0) {
    say(
      'objects',
      'fail',
      `Nothing in it is named for a module. Name the object for each: ${list(targets.map((target) => `hs_${target.id}`))}.`,
    )
  } else {
    say('objects', 'pass', `Found ${list(report.found)}.`)
    const missing = targets.filter((target) => target.shown && !found.includes(target))
    if (missing.length > 0) {
      say('objects', 'warn', `No object for ${list(missing.map((target) => target.name))}: nothing in this room will open ${missing.length === 1 ? 'it' : 'them'}.`)
    }
  }
  if (strays.size > 0) {
    const names = [...strays]
    say(
      'objects',
      'warn',
      `${list(names.slice(0, 4))}${names.length > 4 ? ' and others' : ''} ${names.length === 1 ? 'is' : 'are'} named for no module, so ${names.length === 1 ? 'it is' : 'they are'} scenery. The modules are ${list(targets.map((target) => target.id))}.`,
    )
  }

  // ---- a face on each ------------------------------------------------------------------
  if (found.length > 0) {
    for (const target of found) {
      const face = parts.faces.get(target.id)
      if (!face) {
        say('faces', 'fail', `hs_${target.id} has no face: add a flat rectangle named face_${target.id} where ${target.name} is to be read.`)
        continue
      }
      if (face.problem) {
        say('faces', 'fail', `face_${target.id} ${face.problem}.`)
        continue
      }
      if (!parts.objects.has(target.id)) say('faces', 'pass', `face_${target.id} has no hs_${target.id} round it: the sheet itself is what is clicked.`)
      const card = parts.cards.get(target.id)
      if (card?.problem) say('faces', 'warn', `card_${target.id} ${card.problem}: the widget is written on the whole face instead.`)
    }
    say('faces', 'pass')
  }

  // ---- light enough ----------------------------------------------------------------------
  if (parts.triangles > MAX_TRIANGLES) {
    say('weight', 'fail', `${number(parts.triangles)} triangles; a room can have ${number(MAX_TRIANGLES)}. Simplify what is far from the camera.`)
  } else if (parts.triangles > MAX_TRIANGLES * 0.4) {
    say('weight', 'warn', `${number(parts.triangles)} triangles: it will run, but a laptop's graphics will feel it.`)
  } else {
    say('weight', 'pass', `${number(parts.triangles)} triangles.`)
  }
  if (parts.largestTexture > MAX_TEXTURE * 2) {
    say('weight', 'fail', `Its largest texture is ${number(parts.largestTexture)} px: many graphics cards can't load it. Keep textures to ${MAX_TEXTURE} px.`)
  } else if (parts.largestTexture > MAX_TEXTURE) {
    say('weight', 'warn', `Its largest texture is ${number(parts.largestTexture)} px: more than ${MAX_TEXTURE} px is slow to load and never seen.`)
  }

  // ---- readable from the camera -------------------------------------------------------------
  // Measured in the picture the room's own camera takes: without a camera, or a face to measure, there is nothing to look at.
  const faced = found.filter((target) => parts.faces.get(target.id)?.corners)
  if (!parts.camera || faced.length === 0) return report

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  let scene: ModelSceneHandle
  try {
    scene = await createModelScene({ canvas, gltf, phase: 'day', pixelRatio: 1 })
  } catch {
    say('readable', 'fail', 'This browser could not draw the room (3D graphics are off or unavailable), so it can’t be checked here.')
    return report
  }
  try {
    scene.setStill(true)
    scene.setView({ left: 0, top: 0, width: WIDTH, height: HEIGHT }, WIDTH, HEIGHT)
    const rest = scene.rest
    const eye = rest.position.clone()
    const local = new Vector3()
    /** A point of the room in the picture, percent — and whether the camera has it in front of it at all. */
    const seen = (point: Vector3) => {
      const behind = local.copy(point).applyMatrix4(rest.matrixWorldInverse).z > -rest.near
      local.copy(point).project(rest)
      return { x: (local.x * 0.5 + 0.5) * 100, y: (0.5 - local.y * 0.5) * 100, behind }
    }
    const raycaster = new Raycaster()
    const direction = new Vector3()
    /** What stands between the camera and a point of a face, if anything does. */
    const blocker = (point: Vector3, face: Object3D): Object3D | null => {
      const distance = direction.copy(point).sub(eye).length()
      raycaster.set(eye, direction.normalize())
      raycaster.near = rest.near
      // Up to just short of the face: what lies on it (its own frame, a decal) is not in front of it.
      raycaster.far = distance * 0.995
      const hit = raycaster
        .intersectObject(parts.root, true)
        .find((candidate) => drawn(candidate.object) && !within(face, candidate.object) && !seeThrough(candidate.object))
      return hit ? hit.object : null
    }

    const faces: Record<string, RoomFace> = {}
    for (const target of faced) {
      const face = parts.faces.get(target.id)!
      const label = `face_${target.id}`
      const corners = (face.corners as Corner[]).map((corner) => new Vector3(...corner))
      const at = corners.map(seen)
      if (at.some((point) => point.behind)) {
        say('readable', 'fail', `${label} is behind the camera.`)
        continue
      }
      if (at.some((point) => point.x < -1 || point.x > 101 || point.y < -1 || point.y > 101)) {
        say('readable', 'fail', `${label} is partly outside the picture: the camera has to see all of it.`)
        continue
      }
      // Its corners run clockwise on the side it is read from.
      let turn = 0
      for (let i = 0; i < 4; i++) {
        const a = at[i]
        const b = at[(i + 1) % 4]
        turn += a.x * 16 * (b.y * 9) - b.x * 16 * (a.y * 9)
      }
      if (turn <= 0) {
        say('readable', 'fail', `${label} faces away from the camera — or its UV map is mirrored, and what is written on it would be backwards.`)
        continue
      }
      const dx = ((at[3].x + at[2].x - at[0].x - at[1].x) / 2) * 16
      const dy = ((at[3].y + at[2].y - at[0].y - at[1].y) / 2) * 9
      const lean = (Math.atan2(Math.abs(dx), dy) * 180) / Math.PI
      if (lean > MOST_LEAN) {
        say(
          'readable',
          'fail',
          `${label} is ${lean > 135 ? 'upside down' : 'on its side'} in the picture: the top of its UV map is the top of what is written on it.`,
        )
        continue
      }
      const centre = corners.reduce((sum, corner) => sum.add(corner), new Vector3()).multiplyScalar(0.25)
      const right = corners[1].clone().sub(corners[0])
      const up = corners[0].clone().sub(corners[3])
      const facing = right.clone().cross(up).normalize().dot(eye.clone().sub(centre).normalize())
      if (facing < LEAST_FACING) {
        say('readable', 'fail', `${label} is seen almost edge-on (${Math.round((Math.acos(Math.max(-1, facing)) * 180) / Math.PI)}° off square): turn it toward the camera.`)
        continue
      }
      // What is read from across the room is the widget's card, where it has one of its own.
      const card = (parts.cards.get(target.id)?.corners ?? (face.corners as Corner[])).map((corner) => new Vector3(...corner))
      const cardAt = card.map(seen)
      const width = (cardAt[1].x - cardAt[0].x + cardAt[2].x - cardAt[3].x) / 2
      const height = (cardAt[3].y - cardAt[0].y + cardAt[2].y - cardAt[1].y) / 2
      const least = target.id === DASHBOARD_TARGET ? LEAST.screen : LEAST.sheet
      if (cardAt.some((point) => point.behind) || width < least.w || height < least.h) {
        say(
          'readable',
          'fail',
          `${label} is too small to read from the camera: ${width.toFixed(1)}% of the picture wide and ${height.toFixed(1)}% high, where ${least.w}% by ${least.h}% is the least. Make it larger, or bring the camera nearer.`,
        )
        continue
      }
      const samples = [centre, ...corners.map((corner) => corner.clone().lerp(centre, 0.4))]
      const blocked = samples.map((sample) => blocker(sample, face.node))
      const inFront = blocked.filter((object): object is Object3D => object !== null)
      if (blocked[0] || inFront.length > 1) {
        say('readable', 'fail', `${label} is hidden behind “${nameOf(inFront[0])}” from the camera.`)
        continue
      }
      if (inFront.length === 1) say('readable', 'warn', `${label} is partly behind “${nameOf(inFront[0])}”.`)
      const shape = right.length() / up.length()
      if (shape < 0.45 || shape > 2.6) {
        say('readable', 'warn', `${label} is very ${shape < 1 ? 'tall' : 'wide'}: a module opened on it will be cramped.`)
      }
      const laidWidth = (width / 100) * DESIGN_WIDTH
      const cardShape = card[0].distanceTo(card[3]) / card[1].distanceTo(card[0])
      faces[target.id] = {
        w: Math.round(laidWidth),
        h: Math.round(laidWidth * cardShape),
        quad: cardAt.map((point): FacePoint => [Number(point.x.toFixed(2)), Number(point.y.toFixed(2))]) as RoomFace['quad'],
      }
    }
    say('readable', 'pass')

    scene.snapshot()
    if (scene.stats.calls > 500) {
      say('weight', 'warn', `It is drawn in ${number(scene.stats.calls)} separate pieces: joining meshes that share a material makes it lighter.`)
    }
    if (!meetsAll(report)) return report

    // ---- the room it makes -------------------------------------------------------------------
    const corner = new Vector3()
    const hotspots: RoomHotspot[] = []
    for (const target of faced) {
      // Its outline in the picture: every part of it, by the corners of the box each part fits in.
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
      for (const object of [...(parts.objects.get(target.id) ?? []), parts.faces.get(target.id)!.node]) {
        object.traverse((part) => {
          if (!(part instanceof Mesh)) return
          if (!part.geometry.boundingBox) part.geometry.computeBoundingBox()
          const box = part.geometry.boundingBox
          if (!box) return
          for (let i = 0; i < 8; i++) {
            corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
            const point = seen(corner.applyMatrix4(part.matrixWorld))
            if (point.behind) continue
            x0 = Math.min(x0, point.x)
            y0 = Math.min(y0, point.y)
            x1 = Math.max(x1, point.x)
            y1 = Math.max(y1, point.y)
          }
        })
      }
      x0 = Math.max(0, x0 - 0.7)
      y0 = Math.max(0, y0 - 0.7)
      x1 = Math.min(100, x1 + 0.7)
      y1 = Math.min(100, y1 + 0.7)
      if (!(x1 > x0 && y1 > y0)) continue
      const round = (value: number) => Number(value.toFixed(2))
      hotspots.push({ id: `model-${target.id}`, target: target.id, x: round(x0), y: round(y0), w: round(x1 - x0), h: round(y1 - y0) })
    }

    // A picture of it at each hour — and, in each, how light every face's surface is: what is written
    // there is written in the ink that shows on it, dark by day on paper, light on it in a dark room.
    const posters = {} as Record<DayPhase, string>
    const probe = document.createElement('canvas')
    probe.width = PROBE.width
    probe.height = PROBE.height
    const reader = probe.getContext('2d', { willReadFrequently: true })
    for (const face of Object.values(faces)) face.dark = []
    for (const phase of ['day', 'dusk', 'night'] as const) {
      scene.setPhase(phase)
      posters[phase] = scene.snapshot()
      if (!reader) continue
      // The frame just drawn, read before anything else is.
      reader.drawImage(canvas, 0, 0, PROBE.width, PROBE.height)
      const pixels = reader.getImageData(0, 0, PROBE.width, PROBE.height)
      for (const [id, face] of Object.entries(faces)) {
        const surface = surfaceOf(pixels, face.quad.map(([x, y]) => ({ x, y })))
        if (!surface) continue
        const dark = surface.mean < DARK_BELOW
        if (dark) face.dark?.push(phase)
        // Against the part of it the ink shows least on.
        const contrast = dark ? (INK.light + 0.05) / (surface.high + 0.05) : (surface.low + 0.05) / (INK.dark + 0.05)
        if (contrast < 2) {
          say('readable', 'warn', `face_${id} is patterned or unevenly lit${phase === 'day' ? '' : ` at ${phase}`}: what is written on it will be hard to read there. A plain surface reads best.`)
        }
      }
    }
    report.room = {
      id: randomUUID(),
      name: file.name,
      controls: gltf.scene.userData.myroomControls === 'menu' ? 'menu' : undefined,
      model: await dataUrlOf(new Blob([bytes], { type: 'model/gltf-binary' })),
      posters,
      hotspots,
      faces,
    }
    return report
  } finally {
    scene.dispose()
  }
}
