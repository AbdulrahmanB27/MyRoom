import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three'

/**
 * The camera of a 3D room, whatever the room is made of: at rest it leans
 * a little with the pointer and drifts. It can frame an object to read
 * its preview, then move up to its face and stop square in front of it
 * so the page can lay the full module on it.
 * The Study Loft's scene and an uploaded model's share it.
 */

export type Corner = [number, number, number]

/** A module's face in the model: where it opens (`panel`) and where its widget shows from across the room (`card`, or the same). Corners clockwise from the top left. */
export interface FaceCorners {
  panel: Corner[]
  card?: Corner[]
}

/** A rectangle of the canvas, CSS px. */
export interface PanelBox {
  left: number
  top: number
  width: number
  height: number
}

/** A face's four corners on the canvas, CSS px: x, y pairs clockwise from the top left. */
export type ScreenQuad = number[]

/** The picture's 16:9 box in the canvas, CSS px. */
export interface StageBox {
  left: number
  top: number
  width: number
  height: number
}

export interface CameraRigOptions {
  /** The picture's shape (width over height) and its vertical field of view, degrees. */
  aspect: number
  vfov: number
  near: number
  far: number
  /** Where the camera rests, and what it looks at from there. */
  position: Vector3
  target: Vector3
  /** Which way is up for it there (a model's camera may be set any way): straight up, unless given. */
  up?: Vector3
  faces: Record<string, FaceCorners>
}

interface Face {
  panel: Vector3[]
  card: Vector3[]
  right: Vector3
  up: Vector3
  normal: Vector3
  width: number
  height: number
}

export interface CameraRig {
  /** Draws the part of the picture the canvas shows. */
  camera: PerspectiveCamera
  /** The view at rest, the whole picture: what a point of the still picture is. */
  rest: PerspectiveCamera
  /** Where the camera is now. */
  position: Vector3
  /** The modules that have a face. */
  faces: string[]
  /** Pixels per metre at one metre from the camera: sizes what is drawn as points. */
  focal(): number
  setView(stage: StageBox, width: number, height: number): void
  /** The pointer over the room, -1 to 1 across and down. */
  setPointer(x: number, y: number): void
  /** Frame a preview or its full module, or return to rest. True when the destination changes. */
  setFocus(target: string | null, preview?: boolean): boolean
  setStill(still: boolean): void
  /** Move for `dt` seconds (`seconds`: the room's own clock, for the drift). Says whether the camera moved, and whether more than the drift does. */
  step(dt: number, seconds: number): { travelling: boolean; hurrying: boolean }
  /** Where a module's panel lies on the canvas once the camera is in front of its face. */
  panelBox(target: string): PanelBox | null
  /** Where a face is drawn now: its widget's card, or the part its panel covers. Null while any corner is behind the camera. */
  quad(target: string, part: 'card' | 'panel'): ScreenQuad | null
  /** The camera stands still in front of this module's face: its panel lies square on the screen. */
  settledOn(target: string): boolean
  /** Where a point of the scene is drawn now: percent of the picture, and how much nearer than at rest. */
  project(point: Corner): { x: number; y: number; scale: number }
}

export function createCameraRig(options: CameraRigOptions): CameraRig {
  const { vfov, aspect } = options
  const camera = new PerspectiveCamera(vfov, aspect, options.near, options.far)
  // The same view without the canvas's crop: what the picture's percentages are measured in.
  const whole = new PerspectiveCamera(vfov, aspect, options.near, options.far)
  const restPosition = options.position.clone()
  const restTarget = options.target.clone()
  const rest = new PerspectiveCamera(vfov, aspect, options.near, options.far)
  rest.position.copy(restPosition)
  if (options.up) rest.up.copy(options.up)
  rest.lookAt(restTarget)
  rest.updateMatrixWorld(true)
  // The room's own measure: everything the camera does is in proportion to how far off it stands.
  const reach = restPosition.distanceTo(restTarget)
  const unit = reach / 4.3
  const position = restPosition.clone()
  const quaternion = rest.quaternion.clone()
  const goalPosition = new Vector3()
  const goalTarget = new Vector3()
  const goalQuaternion = new Quaternion()
  const basis = new Matrix4()
  const moved = new Vector3()
  const turned = new Quaternion()
  const scratch = new Vector3()
  // "Up" and "across" as the resting camera has them: a model may stand any way up.
  const UP = new Vector3(0, 1, 0).applyQuaternion(rest.quaternion)
  const ACROSS = new Vector3(1, 0, 0).applyQuaternion(rest.quaternion)
  const pointer = { x: 0, y: 0 }
  let still = false
  let viewWidth = 0
  let viewHeight = 0
  let stageHeight = 1080

  function applyCamera() {
    camera.position.copy(position)
    camera.quaternion.copy(quaternion)
    camera.updateMatrixWorld(true)
    whole.position.copy(position)
    whole.quaternion.copy(quaternion)
    whole.updateMatrixWorld(true)
  }
  applyCamera()

  const faces = new Map<string, Face>()
  for (const [id, face] of Object.entries(options.faces)) {
    const panel = face.panel.map((corner) => new Vector3(...corner))
    const right = panel[1].clone().sub(panel[0])
    const up = panel[0].clone().sub(panel[3])
    const width = right.length()
    const height = up.length()
    // Square to each other, exactly: a model's corners are rounded.
    right.normalize()
    const normal = right.clone().cross(up).normalize()
    up.copy(normal).cross(right)
    faces.set(id, { panel, card: (face.card ?? face.panel).map((corner) => new Vector3(...corner)), right, up, normal, width, height })
  }
  let focus: Face | null = null
  let preview = false
  /** Seconds since the camera was last sent somewhere: a journey starts gently and ends on the spot. */
  let journey = 1e9

  const focal = () => stageHeight / (2 * Math.tan((vfov * Math.PI) / 360))

  /** Centre the writing, keeping the object around it visible above the preview controls. */
  function aimPreview(face: Face) {
    // A tiny label belongs in a view of its whole box. A note on a wide board gets the centre.
    const label = face.card[0].distanceTo(face.card[3]) < face.height * 0.5
    const subject = label ? face.panel : face.card
    goalTarget.copy(subject[0]).add(subject[2]).multiplyScalar(0.5)
    const controls = Math.min(76, viewHeight / 3)
    // Leave a little scenery around the object, including its frame, pins or stand.
    const halfWidth = viewWidth * 0.86 / 2
    const halfHeight = (viewHeight - controls) * 0.8 / 2
    const lens = focal()
    const offset = controls / (2 * lens)
    // Take the distance required by the furthest edge on either side of the subject. A card
    // can sit off centre or in front of its panel, especially in an uploaded room.
    let distance = options.near
    for (const points of [face.panel, face.card]) {
      for (const point of points) {
        scratch.copy(point).sub(goalTarget)
        const depth = scratch.dot(face.normal)
        const across = lens * Math.abs(scratch.dot(face.right)) / halfWidth
        const up = lens * Math.abs(scratch.dot(face.up) + depth * offset) / halfHeight
        distance = Math.max(distance, depth + Math.max(options.near, across, up))
      }
    }
    goalPosition.copy(goalTarget).addScaledVector(face.normal, distance).addScaledVector(face.up, -offset * distance)
  }

  /**
   * How a face fits the canvas with the camera square in front of it: as
   * large as the window allows, inside a margin — a screen up to a desk
   * monitor's size, a sheet up to a page's. A sheet too narrow to work on
   * at that size comes nearer still and runs off the bottom of the window,
   * the panel with it: it then covers the sheet's top (`share` of its height).
   */
  function fitOf(face: Face): (PanelBox & { scale: number; share: number }) | null {
    if (viewWidth === 0) return null
    const margin = Math.max(20, viewHeight * 0.035)
    const availableWidth = viewWidth - Math.max(20, viewWidth * 0.03) * 2
    const availableHeight = viewHeight - margin * 2
    const most = face.width / face.height > 1.25 ? 1760 : 900
    let scale = Math.min(availableWidth / face.width, availableHeight / face.height, most / face.width)
    const least = Math.min(560, availableWidth)
    if (face.width * scale < least) scale = least / face.width
    const width = face.width * scale
    const all = face.height * scale
    const height = all > availableHeight + 0.5 ? Math.min(all, viewHeight - margin) : all
    return {
      left: (viewWidth - width) / 2,
      top: all > availableHeight + 0.5 ? margin : (viewHeight - height) / 2,
      width,
      height,
      scale,
      share: height / all,
    }
  }

  function aimAt(face: Face) {
    if (preview) {
      aimPreview(face)
    } else {
      const fit = fitOf(face)
      if (!fit) return
      // Match the centre of the visible part of the sheet to the centre of the module panel.
      const below = (fit.top + fit.height / 2 - viewHeight / 2) / fit.scale
      goalTarget.copy(face.panel[0]).add(face.panel[1]).multiplyScalar(0.5).addScaledVector(face.up, below - face.height * fit.share * 0.5)
      goalPosition.copy(goalTarget).addScaledVector(face.normal, focal() / fit.scale)
    }
    goalQuaternion.setFromRotationMatrix(basis.makeBasis(face.right, face.up, face.normal))
  }

  /** The panel's corners on its face: the whole of it, or its top `share`. */
  function panelCorners(face: Face, share: number): Vector3[] {
    if (share >= 1) return face.panel
    const down = -face.height * share
    return [face.panel[0], face.panel[1], face.panel[1].clone().addScaledVector(face.up, down), face.panel[0].clone().addScaledVector(face.up, down)]
  }

  const corner = new Vector3()
  function onScreen(points: Vector3[]): ScreenQuad | null {
    const quad: ScreenQuad = []
    for (const point of points) {
      corner.copy(point).applyMatrix4(camera.matrixWorldInverse)
      // Behind the camera, or as good as: no place on the screen.
      if (corner.z > -options.near) return null
      corner.applyMatrix4(camera.projectionMatrix)
      quad.push((corner.x * 0.5 + 0.5) * viewWidth, (0.5 - corner.y * 0.5) * viewHeight)
    }
    return quad
  }

  const projected = new Vector3()

  return {
    camera,
    rest,
    position,
    faces: [...faces.keys()],
    focal,
    setView(stage, width, height) {
      viewWidth = Math.max(1, Math.round(width))
      viewHeight = Math.max(1, Math.round(height))
      stageHeight = stage.height
      camera.setViewOffset(stage.width, stage.height, -stage.left, -stage.top, width, height)
      // In front of a face, the window's new size is a new place to stand: go there, exactly.
      if (focus) journey = 0
    },
    setPointer(x, y) {
      pointer.x = Math.max(-1, Math.min(1, x))
      pointer.y = Math.max(-1, Math.min(1, y))
    },
    setFocus(target, showPreview = false) {
      const next = (target && faces.get(target)) || null
      const nextPreview = next !== null && showPreview
      if (next === focus && preview === nextPreview) return false
      focus = next
      preview = nextPreview
      journey = 0
      return true
    },
    setStill(next) {
      still = next
    },
    step(dt, seconds) {
      if (focus && viewWidth) {
        // The destination only changes when the focus or the viewport changes.
        if (journey === 0) aimAt(focus)
      } else {
        goalPosition.copy(restPosition)
        goalTarget.copy(restTarget)
        if (!still) {
          goalPosition.addScaledVector(ACROSS, (pointer.x * 0.2 + Math.sin(seconds * 0.11) * 0.018) * unit)
          goalPosition.addScaledVector(UP, (-pointer.y * 0.08 + Math.sin(seconds * 0.083 + 1) * 0.01) * unit)
          goalTarget.addScaledVector(ACROSS, pointer.x * 0.05 * unit)
          goalTarget.addScaledVector(UP, -pointer.y * 0.025 * unit)
        }
        goalQuaternion.setFromRotationMatrix(basis.lookAt(goalPosition, goalTarget, UP))
      }
      journey += dt
      moved.copy(position)
      turned.copy(quaternion)
      const gap = position.distanceTo(goalPosition)
      const angle = quaternion.angleTo(goalQuaternion)
      if (still) {
        position.copy(goalPosition)
        quaternion.copy(goalQuaternion)
      } else if (focus || journey < 2.5) {
        // Sent somewhere: off gently, most of the way quickly, and the last of it at a walk — so it
        // arrives, exactly, instead of creeping up on the place for seconds. (In front of a face it
        // stays this way: there it must stand exactly still.)
        const ease = 1 - Math.exp(-dt * 4.6 * Math.min(1, 0.3 + journey / 0.25))
        const pace = Math.max(gap * ease, Math.min(gap, 0.3 * unit * dt))
        if (gap - pace < 1e-6 * unit) position.copy(goalPosition)
        else position.addScaledVector(scratch.copy(goalPosition).sub(position), pace / gap)
        const turn = Math.max(angle * ease, Math.min(angle, 0.35 * dt))
        if (angle - turn < 1e-6) quaternion.copy(goalQuaternion)
        else quaternion.rotateTowards(goalQuaternion, turn)
      } else {
        const ease = 1 - Math.exp(-dt * 3.2)
        position.lerp(goalPosition, ease)
        quaternion.slerp(goalQuaternion, ease)
      }
      const travel = moved.distanceToSquared(position) / (unit * unit) + turned.angleTo(quaternion) ** 2
      const travelling = travel > 1e-10
      if (travelling) applyCamera()
      // The idle drift is not a journey: only a real move keeps every frame coming.
      return { travelling, hurrying: travel > 4e-8 }
    },
    panelBox(target) {
      const face = faces.get(target)
      const fit = face && fitOf(face)
      return fit ? { left: fit.left, top: fit.top, width: fit.width, height: fit.height } : null
    },
    quad(target, part) {
      const face = faces.get(target)
      if (!face) return null
      if (part === 'card') return onScreen(face.card)
      const fit = fitOf(face)
      return fit && onScreen(panelCorners(face, fit.share))
    },
    settledOn(target) {
      if (journey === 0 || preview || !focus || focus !== faces.get(target)) return false
      return position.equals(goalPosition) && quaternion.equals(goalQuaternion)
    },
    project(point) {
      projected.set(point[0], point[1], point[2])
      const restDepth = -scratch.copy(projected).applyMatrix4(rest.matrixWorldInverse).z
      const depth = -scratch.copy(projected).applyMatrix4(whole.matrixWorldInverse).z
      projected.project(whole)
      return { x: (projected.x * 0.5 + 0.5) * 100, y: (0.5 - projected.y * 0.5) * 100, scale: restDepth / Math.max(options.near, depth) }
    },
  }
}
