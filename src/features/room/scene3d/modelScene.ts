import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  NeutralToneMapping,
  Raycaster,
  Scene,
  Sphere,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Light,
  type Material,
  type Object3D,
  type PerspectiveCamera,
} from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { DayPhase } from '@/core/theme/daylight'
import { createCameraRig, type FaceCorners } from './cameraRig'
import { createFrameLoop } from './frameLoop'
import { createModelAnimation } from './modelAnimation'
import { readRoomModel, type ModelParts } from './modelRoom'
import type { SceneHandle } from './sceneHandle'

/**
 * A room someone made: their own model (a .glb that meets
 * docs/CUSTOM_3D_ROOM.md — a camera, an object per module, a face on
 * each), drawn as it is. Its materials are its own; the hour only changes
 * the light that falls on them (and the sky behind, and how bright it all
 * is, which is what a model with its light already painted in gets).
 * The camera, the faces and when frames are drawn are the Study Loft's
 * (cameraRig.ts, frameLoop.ts): the page drives both rooms the same way.
 */

export interface ModelSceneOptions {
  eco?: boolean
  canvas: HTMLCanvasElement
  /** The model: a .glb's URL, or one read already (the editor's check has it in hand). */
  url?: string
  gltf?: GLTF
  phase: DayPhase
  onFrame?: () => void
  onLost?: (lost: boolean) => void
  /** Pixels drawn per CSS pixel, when it is not the screen's to say (a picture taken of the room). */
  pixelRatio?: number
}

export interface ModelSceneHandle extends SceneHandle {
  model: ModelParts
  /** The view at rest, the whole picture: what the editor's check measures a model against. */
  rest: PerspectiveCamera
  /** The room at rest as a still picture (a data URL): what stands for it before it is drawn, and where it can't be. */
  snapshot(): string
}

interface PhaseLight {
  sky: string
  ground: string
  ambient: number
  key: string
  power: number
  backdrop: string
  exposure: number
}

// Gentle on purpose: the hour should tint a model, not repaint it — what is written on its faces has to stay readable.
const LIGHT: Record<DayPhase, PhaseLight> = {
  day: { sky: '#eef5ff', ground: '#b8a48e', ambient: 2.0, key: '#fff1dc', power: 2.4, backdrop: '#bcd8f2', exposure: 1 },
  dusk: { sky: '#ffe6d2', ground: '#84645c', ambient: 1.7, key: '#ffc194', power: 1.5, backdrop: '#e3ab8c', exposure: 0.94 },
  night: { sky: '#8394da', ground: '#22203a', ambient: 1.0, key: '#a9bbff', power: 0.6, backdrop: '#121935', exposure: 0.8 },
}

const ASPECT = 16 / 9

export async function createModelScene(options: ModelSceneOptions): Promise<ModelSceneHandle> {
  const { canvas } = options
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.toneMapping = NeutralToneMapping
  const fail = (error: unknown): never => {
    // A model that can't be a room gives its context back and stays a picture.
    renderer.dispose()
    renderer.forceContextLoss()
    throw error
  }
  const gltf = options.gltf ?? (await new GLTFLoader().loadAsync(options.url ?? '').catch(fail))
  const model = readRoomModel(gltf)
  if (!model.camera) return fail(new Error('the model has no camera'))
  const root = model.root
  const animation = createModelAnimation(model, gltf.animations)
  const scene = new Scene()
  scene.add(root)

  // ---- where it stands -------------------------------------------------------------
  const faces: Record<string, FaceCorners> = {}
  const centre = new Vector3()
  let corners = 0
  for (const [target, face] of model.faces) {
    if (!face.corners) continue
    faces[target] = { panel: face.corners, card: model.cards.get(target)?.corners }
    for (const corner of face.corners) {
      centre.add(new Vector3(...corner))
      corners += 1
    }
  }
  const bounds = new Box3().setFromObject(root).getBoundingSphere(new Sphere())
  if (corners > 0) centre.multiplyScalar(1 / corners)
  else centre.copy(bounds.center)
  // How far off the room is: everything the camera does is in proportion to it.
  const reach = Math.max(bounds.radius * 0.05, centre.clone().sub(model.camera.position).dot(model.camera.forward), 1e-3)
  const rig = createCameraRig({
    aspect: ASPECT,
    vfov: model.camera.vfov,
    near: reach * 0.02,
    far: (model.camera.position.distanceTo(bounds.center) + bounds.radius) * 2.5 + reach,
    position: model.camera.position,
    target: model.camera.position.clone().addScaledVector(model.camera.forward, reach),
    up: model.camera.up,
    faces,
  })
  const camera = rig.camera

  // ---- its light, by the hour ---------------------------------------------------------
  // A model that brings lights is lit by them: the hour only fills in a little. One that brings none gets a
  // sky and a sun of ours, from over the left shoulder.
  let ownLights = false
  root.traverse((object) => {
    if ((object as Light).isLight) ownLights = true
  })
  const sky = new HemisphereLight()
  const sun = new DirectionalLight()
  const across = new Vector3(1, 0, 0).applyQuaternion(rig.rest.quaternion)
  sun.position.copy(model.camera.position).addScaledVector(model.camera.up, reach * 0.9).addScaledVector(across, -reach * 0.6)
  sun.target.position.copy(centre)
  scene.add(sky, sun, sun.target)
  let phase = options.phase
  function applyLight() {
    const light = LIGHT[phase]
    sky.color.set(light.sky)
    sky.groundColor.set(light.ground)
    sky.intensity = light.ambient * (ownLights ? 0.3 : 1)
    sun.color.set(light.key)
    sun.intensity = ownLights ? 0 : light.power
    scene.background = new Color(light.backdrop)
    renderer.toneMappingExposure = light.exposure
  }
  applyLight()

  // ---- what answers the pointer ---------------------------------------------------------
  // A module's object and its face are one thing to point at; each brightens on its own, so the
  // materials they draw with are theirs alone.
  const owner = new Map<Object3D, string>()
  const tints = new Map<string, { material: Material & { color: Color }; base: Color }[]>()
  const boost = new Map<string, { now: number; goal: number }>()
  const pickable: Object3D[] = []
  const claim = (object: Object3D, target: string) => {
    owner.set(object, target)
    pickable.push(object)
    object.traverse((part) => {
      if (!(part instanceof Mesh)) return
      const own = (Array.isArray(part.material) ? part.material : [part.material]).map((material: Material) => material.clone())
      part.material = Array.isArray(part.material) ? own : own[0]
      for (const material of own) {
        const coloured = material as Material & { color?: Color }
        if (coloured.color) tints.set(target, [...(tints.get(target) ?? []), { material: coloured as Material & { color: Color }, base: coloured.color.clone() }])
      }
    })
  }
  for (const [target, objects] of model.objects) for (const object of objects) claim(object, target)
  for (const [target, face] of model.faces) if (!ownerOf(face.node)) claim(face.node, target)
  for (const target of new Set(owner.values())) boost.set(target, { now: 1, goal: 1 })
  function ownerOf(object: Object3D): string | undefined {
    for (let node: Object3D | null = object; node; node = node.parent) {
      const target = owner.get(node)
      if (target !== undefined) return target
    }
    return undefined
  }

  // ---- the loop -----------------------------------------------------------------------
  let disposed = false
  let still = false
  let running = true
  let viewWidth = 0
  let viewHeight = 0
  const started = performance.now()

  function resize() {
    if (viewWidth === 0) return
    renderer.setPixelRatio(options.pixelRatio ?? Math.min(window.devicePixelRatio || 1, loop.ratioCap()))
    renderer.setSize(viewWidth, viewHeight, false)
  }

  const boostsMoving = () => [...boost.values()].some((entry) => Math.abs(entry.goal - entry.now) > 0.003)

  function step(now: number, dt: number): boolean {
    const { travelling, hurrying } = rig.step(dt, (now - started) / 1000)
    if (running && !still) animation?.update(dt)
    for (const [target, entry] of boost) {
      if (entry.now === entry.goal) continue
      entry.now += (entry.goal - entry.now) * (still ? 1 : Math.min(1, dt * 9))
      if (Math.abs(entry.goal - entry.now) < 0.002) entry.now = entry.goal
      for (const tint of tints.get(target) ?? []) tint.material.color.copy(tint.base).multiplyScalar(entry.now)
    }
    renderer.render(scene, camera)
    if (travelling) options.onFrame?.()
    return hurrying
  }

  const loop = createFrameLoop({
    eco: options.eco,
    step,
    busy: boostsMoving,
    ready: () => !disposed && viewWidth > 0,
    onSlow: resize,
    calls: () => renderer.info.render.calls,
    // Nothing in it tells the time: a still room draws when it is asked to.
    stillEvery: 0,
  })

  const raycaster = new Raycaster()
  const ndc = new Vector2()

  // Drop Three's per-context disposal listeners before a restored renderer uploads the same
  // objects again. Their CPU geometry and source images are still available for that upload.
  function releaseGpuResources() {
    root.traverse((object) => {
      if (!(object instanceof Mesh)) return
      object.geometry.dispose()
      for (const material of (Array.isArray(object.material) ? object.material : [object.material]) as (Material & Record<string, unknown>)[]) {
        for (const value of Object.values(material)) if ((value as { isTexture?: boolean } | null)?.isTexture) (value as { dispose(): void }).dispose()
        material.dispose()
      }
    })
  }

  const lost = (event: Event) => {
    event.preventDefault()
    releaseGpuResources()
    if (!disposed) options.onLost?.(true)
  }
  const restored = () => {
    resize()
    loop.renderOnce()
    options.onFrame?.()
    options.onLost?.(false)
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)

  return {
    model,
    rest: rig.rest,
    snapshot() {
      renderer.render(scene, camera)
      loop.stats.calls = renderer.info.render.calls
      return canvas.toDataURL('image/webp', 0.86)
    },
    setPhase(next) {
      if (!LIGHT[next] || next === phase) return
      phase = next
      applyLight()
      loop.wake()
    },
    // The weather is the Study Loft's window's: a model has none to show.
    setWeather() {},
    setView(stage, width, height) {
      viewWidth = Math.max(1, Math.round(width))
      viewHeight = Math.max(1, Math.round(height))
      rig.setView(stage, width, height)
      resize()
      loop.schedule()
      loop.renderOnce()
      options.onFrame?.()
    },
    setPointer(x, y) {
      rig.setPointer(x, y)
      loop.nudge()
    },
    setFocus(target, preview) {
      if (rig.setFocus(target, preview)) loop.wake()
    },
    faces: rig.faces,
    panelBox: rig.panelBox,
    quad: rig.quad,
    settledOn: rig.settledOn,
    objectAt(x, y) {
      if (viewWidth === 0) return null
      ndc.set((x / viewWidth) * 2 - 1, 1 - (y / viewHeight) * 2)
      raycaster.setFromCamera(ndc, camera)
      const hit = raycaster.intersectObjects(pickable, true)[0]
      const target = hit && ownerOf(hit.object)
      return target === undefined ? null : { node: target, target }
    },
    setHover(node) {
      for (const [target, entry] of boost) entry.goal = target === node ? 1.22 : 1
      loop.wake()
    },
    touch: () => false,
    setStill(next) {
      if (still === next) return
      still = next
      rig.setStill(next)
      loop.setStill(next)
      loop.renderOnce()
      options.onFrame?.()
    },
    setRunning(next) {
      running = next
      if (loop.setRunning(next) && next) loop.renderOnce()
    },
    pick(xPercent, yPercent) {
      ndc.set((xPercent / 100) * 2 - 1, 1 - (yPercent / 100) * 2)
      raycaster.setFromCamera(ndc, rig.rest)
      const hit = raycaster.intersectObject(root, true)[0]
      if (!hit) {
        const far = raycaster.ray.at(reach, new Vector3())
        return { point: [far.x, far.y, far.z], node: null }
      }
      return { point: [hit.point.x, hit.point.y, hit.point.z], node: ownerOf(hit.object) ?? null }
    },
    project: rig.project,
    stats: loop.stats,
    dispose() {
      disposed = true
      loop.dispose()
      animation?.dispose()
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      releaseGpuResources()
      renderer.dispose()
      // Hand the context back now, not whenever the canvas is collected.
      renderer.forceContextLoss()
    },
  }
}
