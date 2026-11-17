import { Mesh, PerspectiveCamera, Vector3, type Material, type Object3D, type Texture } from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Corner } from './cameraRig'

/**
 * What makes a model a room (docs/CUSTOM_3D_ROOM.md), read out of a glTF:
 *
 * - a camera — where you stand to look at the room;
 * - objects named `hs_<module>` — what is clicked;
 * - on each a face, `face_<module>`: a flat rectangle with a UV map, which
 *   the module's widget is written on and the module opens on (and,
 *   optionally, `card_<module>`: a smaller rectangle for the widget alone).
 *
 * Reading only: whether what is here is good enough to be a room is
 * modelCheck.ts's to say, and drawing it modelScene.ts's.
 */

export type PartKind = 'hs' | 'face' | 'card'

/** `hs_tasks`, `face_tasks.001`, `HS-Tasks`: the kind, and the module after it. (Loaders tidy names: `.001` arrives as `001`.) */
export function partOf(name: string): { kind: PartKind; target: string } | null {
  const match = /^(hs|face|card)[_\-. ]([a-z]+)/i.exec(name)
  return match ? { kind: match[1].toLowerCase() as PartKind, target: match[2].toLowerCase() } : null
}

export interface ModelFace {
  node: Object3D
  /** Its corners in the room: top left, top right, bottom right, bottom left — when it has four to give. */
  corners?: Corner[]
  /** Why it can't be written on as it is. */
  problem?: string
}

export interface ModelParts {
  root: Object3D
  /** Where you stand: the file's first camera, as it is placed. */
  camera?: { position: Vector3; forward: Vector3; up: Vector3; vfov: number }
  /** What is clicked, by module: every part named for it. */
  objects: Map<string, Object3D[]>
  faces: Map<string, ModelFace>
  cards: Map<string, ModelFace>
  triangles: number
  /** The longest side of the biggest picture in it, px. */
  largestTexture: number
}

const TEXTURES = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap'] as const

/**
 * A face's corners from its mesh. The UV map says which way up it is —
 * the corner at the top left of the map is the sheet's top left — so a
 * plane can be turned any way in the room and still be read the right
 * way round; and its front is the side its corners run clockwise on.
 */
function readFace(node: Object3D): ModelFace {
  let mesh: Mesh | undefined
  node.traverse((object) => {
    if (!mesh && object instanceof Mesh) mesh = object
  })
  if (!mesh) return { node, problem: 'has no surface: it must be a flat rectangle (a plane)' }
  const position = mesh.geometry.getAttribute('position')
  const uv = mesh.geometry.getAttribute('uv')
  if (!position || position.count < 4) return { node, problem: 'is not a rectangle: it needs four corners' }
  if (!uv) return { node, problem: 'has no UV map, so there is no telling which way up it is (a plain plane has one)' }
  mesh.updateWorldMatrix(true, false)
  const points: Vector3[] = []
  // The map's corners: (0,0) is its top left as the file stores it.
  const best = { tl: 0, tr: 0, br: 0, bl: 0 }
  const score = { tl: Infinity, tr: -Infinity, br: -Infinity, bl: Infinity }
  for (let i = 0; i < position.count; i++) {
    points.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
    const u = uv.getX(i)
    const v = uv.getY(i)
    if (u + v < score.tl) [score.tl, best.tl] = [u + v, i]
    if (u + v > score.br) [score.br, best.br] = [u + v, i]
    if (u - v > score.tr) [score.tr, best.tr] = [u - v, i]
    if (u - v < score.bl) [score.bl, best.bl] = [u - v, i]
  }
  const [tl, tr, br, bl] = [points[best.tl], points[best.tr], points[best.br], points[best.bl]]
  const right = tr.clone().sub(tl)
  const down = bl.clone().sub(tl)
  const width = right.length()
  const height = down.length()
  if (!(width > 1e-6 && height > 1e-6)) return { node, problem: 'has no size, or its UV map is all one point' }
  // A rectangle: opposite sides alike, corners square — within a few percent.
  const size = Math.max(width, height)
  const skew = Math.abs(right.dot(down)) / (width * height)
  const far = br.clone().sub(tl).sub(right).sub(down).length() / size
  if (skew > 0.05 || far > 0.05) return { node, problem: 'is not a rectangle: its corners are not square' }
  // Flat: every point of it in the corners' plane.
  const normal = right.clone().cross(down).normalize()
  for (const point of points) {
    if (Math.abs(point.clone().sub(tl).dot(normal)) / size > 0.02) return { node, problem: 'is not flat' }
  }
  const corner = (point: Vector3): Corner => [point.x, point.y, point.z]
  return { node, corners: [corner(tl), corner(tr), corner(br), corner(bl)] }
}

export function readRoomModel(gltf: GLTF): ModelParts {
  const root = gltf.scene
  root.updateMatrixWorld(true)
  const model: ModelParts = { root, objects: new Map(), faces: new Map(), cards: new Map(), triangles: 0, largestTexture: 0 }

  const seen = new Set<Texture>()
  root.traverse((object) => {
    const part = partOf(object.name)
    if (part?.kind === 'hs') model.objects.set(part.target, [...(model.objects.get(part.target) ?? []), object])
    // The first of a name is the one: a second sheet for the same module is scenery.
    if (part?.kind === 'face' && !model.faces.has(part.target)) model.faces.set(part.target, readFace(object))
    if (part?.kind === 'card' && !model.cards.has(part.target)) model.cards.set(part.target, readFace(object))
    if (!(object instanceof Mesh)) return
    const index = object.geometry.getIndex()
    model.triangles += Math.floor((index ? index.count : (object.geometry.getAttribute('position')?.count ?? 0)) / 3)
    for (const material of (Array.isArray(object.material) ? object.material : [object.material]) as (Material & Record<string, unknown>)[]) {
      for (const key of TEXTURES) {
        const texture = material[key] as Texture | null | undefined
        if (!texture || seen.has(texture)) continue
        seen.add(texture)
        const image = texture.image as { width?: number; height?: number } | undefined
        model.largestTexture = Math.max(model.largestTexture, image?.width ?? 0, image?.height ?? 0)
      }
    }
  })

  const camera = gltf.cameras.find((candidate): candidate is PerspectiveCamera => candidate instanceof PerspectiveCamera)
  if (camera) {
    camera.updateWorldMatrix(true, false)
    const position = new Vector3().setFromMatrixPosition(camera.matrixWorld)
    const forward = new Vector3(0, 0, -1).transformDirection(camera.matrixWorld)
    const up = new Vector3(0, 1, 0).transformDirection(camera.matrixWorld)
    model.camera = { position, forward, up, vfov: camera.fov }
  }
  return model
}
