import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { DayPhase } from '@/core/theme/daylight'
import { quadTransform } from '../faces'
import type { SceneSource } from '../presets'
import { useRoomScene, type PanelBox } from '../roomScene'
import type { WeatherKind } from '../WeatherLayer'
import type { StageBox } from '../useRoomStage'
import type { SceneHandle, SceneObject, ScenePick, ScreenQuad } from './sceneHandle'

export interface RoomSceneProps {
  eco?: boolean
  source: SceneSource
  /** The picture's box: the scene is drawn to the same 16:9 frame, so the picture and the scene agree. */
  stage: StageBox | null
  phase: DayPhase
  weather?: WeatherKind
  /** The module (or the dashboard) that is open: the camera goes up to its face. */
  open: string | null
  /** Keep the actual widget visible while the camera frames it for reading. */
  preview?: string
  /** Nothing of the room can be seen (an overlay at full screen): draw nothing. */
  covered: boolean
  /** What the room's objects open, and are called (a module the room doesn't show is not in it: its object is scenery). */
  names: Record<string, string>
  /** An object was clicked: the shell decides how to show it. `at`: where, in the window. */
  onOpen: (target: string, at: { cx: number; cy: number }) => void
}

/** An element that rides on the room: `data-room-anchor="x,y"`, its centre in percent of the picture at rest. */
const ANCHORED = '[data-room-anchor]'
/** A module's widget on its object (RoomFaces): `data-room-face="<module>"`, laid onto the face's card. */
const FACE = '[data-room-face]'
/** The open module's panel (RoomOverlay): `data-room-panel="<module>"`, laid onto the face itself. */
const PANEL = '[data-room-panel]'

/**
 * `?poster=day|dusk|night` before the hash: the room as its still picture
 * at that hour, for making the preset's posters (docs/DEVELOPING.md).
 */
const POSTER = new URLSearchParams(window.location.search).get('poster') as DayPhase | null

/** The OS asks for less motion, or the desktop app is on battery (`data-motion`): the room holds still. */
function prefersStill(): boolean {
  return (
    POSTER !== null ||
    document.documentElement.dataset.motion === 'reduced' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** Whether a point is inside a quad (convex, corners in order). */
function inQuad(quad: ScreenQuad, x: number, y: number): boolean {
  let side = 0
  for (let i = 0; i < 8; i += 2) {
    const cross = (quad[(i + 2) % 8] - quad[i]) * (y - quad[i + 1]) - (quad[(i + 3) % 8] - quad[i + 1]) * (x - quad[i])
    if (cross !== 0) {
      if (side !== 0 && Math.sign(cross) !== side) return false
      side = Math.sign(cross)
    }
  }
  return true
}

/** Whether a quad is where it was last drawn, to a fraction of a pixel: not worth a style change. */
function sameQuad(a: ScreenQuad | undefined, b: ScreenQuad): boolean {
  if (!a) return false
  for (let i = 0; i < 8; i++) if (Math.abs(a[i] - b[i]) > 0.12) return false
  return true
}

interface SceneOptions {
  eco: boolean
  canvas: HTMLCanvasElement
  phase: DayPhase
  onFrame: () => void
  onLost: (lost: boolean) => void
  poster: boolean
}

async function createScene(source: SceneSource, options: SceneOptions): Promise<SceneHandle> {
  if (source.kind === 'model') {
    const { createModelScene } = await import('./modelScene')
    return createModelScene({ eco: options.eco, canvas: options.canvas, phase: options.phase, onFrame: options.onFrame, onLost: options.onLost, url: source.url })
  }
  const { createBakedScene } = await import('./bakedScene')
  return createBakedScene({ ...options, base: source.base })
}

/**
 * The 3D room, over the preset's still picture of itself: the picture
 * shows until the scene is ready (and stays if it never is), then the
 * canvas fades in on top, drawn from the same camera. Everything written
 * in the room is the page's own — the modules' widgets on their objects,
 * the open module's panel — and follows the camera from here: each laid,
 * frame by frame, on the thing it belongs to. When the camera stands in
 * front of an open module's face the panel lies square on the screen, and
 * is left alone: plain, sharp, the page's.
 *
 * The objects themselves answer the pointer: the one under it brightens
 * and says its name, and a click brings it closer — no outline drawn
 * round anything. The page still has to be told the pointer is on
 * something (the desktop app passes clicks on bare wallpaper through to
 * the desktop: `data-desktop`), so a catcher over the picture is switched
 * on while the pointer is over an object, and off again over the wall.
 */
export default function RoomScene({ source, eco = false, stage, phase, weather, open, preview, covered, names, onOpen }: RoomSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const catcherRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLSpanElement>(null)
  const sceneRef = useRef<SceneHandle | null>(null)
  const placeRef = useRef<(() => void) | null>(null)
  const faceAtRef = useRef<((clientX: number, clientY: number) => string | null) | null>(null)
  const unpointRef = useRef<(() => void) | null>(null)
  const [live, setLive] = useState(false)
  // Read by the scene's callbacks, which outlive renders.
  const stageRef = useRef(stage)
  stageRef.current = stage
  const shownPhase = POSTER ?? phase
  const phaseRef = useRef(shownPhase)
  phaseRef.current = shownPhase
  const namesRef = useRef(names)
  namesRef.current = names
  const onOpenRef = useRef(onOpen)
  onOpenRef.current = onOpen
  const inspecting = useRef(false)
  inspecting.current = Boolean(open || preview)
  const picks = useRef(new Map<string, ScenePick>())
  // A model's URL is the model itself (megabytes of data URL): its upload's id tells two apart.
  const sourceKey = source.kind === 'baked' ? `baked:${source.base}` : `model:${source.id}`
  const sourceRef = useRef(source)
  sourceRef.current = source

  useEffect(() => {
    const host = hostRef.current
    const catcher = catcherRef.current
    const label = labelRef.current
    const stageElement = host?.parentElement
    const room = stageElement?.parentElement
    if (!host || !catcher || !label || !stageElement || !room) return
    const canvas = document.createElement('canvas')
    canvas.className = 'block h-full w-full'
    canvas.dataset.desktop = ''
    host.append(canvas)
    let cancelled = false
    let scene: SceneHandle | null = null
    const known = picks.current

    let lost = false
    const pickOf = (key: string): ScenePick | undefined => {
      if (!scene) return undefined
      let pick = known.get(key)
      if (!pick) {
        const [x, y] = key.split(',').map(Number)
        if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined
        pick = scene.pick(x, y)
        known.set(key, pick)
      }
      return pick
    }

    /** Move every anchored element to where its object is drawn now — when that is somewhere new. */
    const placed = new WeakMap<HTMLElement, { dx: number; dy: number; scale: number }>()
    const laid = new WeakMap<HTMLElement, ScreenQuad>()
    let panelLaid: ScreenQuad | undefined
    const follow = () => {
      const box = stageRef.current
      if (!scene || !box || lost) return
      for (const element of stageElement.querySelectorAll<HTMLElement>(ANCHORED)) {
        const key = element.dataset.roomAnchor ?? ''
        const pick = pickOf(key)
        if (!pick) continue
        const [x, y] = key.split(',').map(Number)
        const now = scene.project(pick.point)
        const dx = ((now.x - x) / 100) * box.width
        const dy = ((now.y - y) / 100) * box.height
        // The camera's idle drift moves things by hundredths of a pixel: not worth a style change.
        const last = placed.get(element)
        if (last && Math.abs(last.dx - dx) < 0.2 && Math.abs(last.dy - dy) < 0.2 && Math.abs(last.scale - now.scale) < 0.0008) continue
        placed.set(element, { dx, dy, scale: now.scale })
        element.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`
        element.style.scale = now.scale.toFixed(4)
      }

      // The widgets, each on its object's face: the stage's own px (the canvas starts at the room's corner).
      for (const element of stageElement.querySelectorAll<HTMLElement>(FACE)) {
        const quad = scene.quad(element.dataset.roomFace ?? '', 'card')
        if (!quad) {
          if (laid.has(element)) element.style.transform = 'scale(0)'
          laid.delete(element)
          continue
        }
        for (let i = 0; i < 8; i += 2) {
          quad[i] -= box.left
          quad[i + 1] -= box.top
        }
        if (sameQuad(laid.get(element), quad)) continue
        laid.set(element, quad)
        element.style.transform = quadTransform(element.offsetWidth, element.offsetHeight, quad) ?? 'scale(0)'
      }

      // The open module's panel, on the face: in perspective while the camera travels, plain once it has arrived.
      const panel = room.querySelector<HTMLElement>(PANEL)
      const target = panel?.dataset.roomPanel
      if (!panel || !target) {
        panelLaid = undefined
        return
      }
      const at = scene.settledOn(target) ? null : scene.panelBox(target)
      const quad = at && scene.quad(target, 'panel')
      if (!at) {
        if (panelLaid || panel.style.transform) panel.style.transform = ''
        panel.style.visibility = ''
        panelLaid = undefined
        return
      }
      if (!quad) {
        panel.style.visibility = 'hidden'
        panelLaid = undefined
        return
      }
      for (let i = 0; i < 8; i += 2) {
        quad[i] -= at.left
        quad[i + 1] -= at.top
      }
      if (sameQuad(panelLaid, quad)) return
      panelLaid = quad
      panel.style.visibility = ''
      panel.style.transform = quadTransform(at.width, at.height, quad) ?? 'scale(0)'
    }
    /** After the page changed something that rides on the room: lay everything again, whatever was remembered. */
    const place = () => {
      for (const element of stageElement.querySelectorAll<HTMLElement>(FACE)) laid.delete(element)
      panelLaid = undefined
      follow()
    }
    placeRef.current = place
    /** The module whose object is drawn at a point of the window — or whose face is, of those the room shows a widget on. */
    faceAtRef.current = (clientX, clientY) => {
      if (!scene) return null
      const object = objectAt(clientX, clientY)
      if (object?.target !== undefined) return object.target
      const bounds = room.getBoundingClientRect()
      for (const element of stageElement.querySelectorAll<HTMLElement>(FACE)) {
        const target = element.dataset.roomFace ?? ''
        // (A box's sheet is only in the air: the module comes up out of it.)
        const quad = element.dataset.kind === 'count' ? null : scene.quad(target, 'panel')
        if (quad && inQuad(quad, clientX - bounds.left, clientY - bounds.top)) return target
      }
      return null
    }

    // ---- the pointer on the objects ---------------------------------------------------
    /** The object at a point of the window, if it answers: a module's the room shows, or a thing of its own. */
    const objectAt = (clientX: number, clientY: number): SceneObject | null => {
      if (!scene || lost) return null
      const bounds = room.getBoundingClientRect()
      const found = scene.objectAt(clientX - bounds.left, clientY - bounds.top)
      return found && (found.target === undefined || namesRef.current[found.target] !== undefined) ? found : null
    }
    let over: SceneObject | null = null
    let focused: string | null = null
    const light = () => scene?.setHover(over?.node ?? focused)
    const point = (object: SceneObject | null, clientX = 0, clientY = 0) => {
      if (object?.node !== over?.node) {
        over = object
        light()
        catcher.toggleAttribute('data-on', object !== null)
        const name = object?.target !== undefined ? namesRef.current[object.target] : undefined
        if (name) label.textContent = name
        label.toggleAttribute('data-on', name !== undefined)
      }
      if (object?.target !== undefined) {
        const bounds = stageElement.getBoundingClientRect()
        const viewport = room.getBoundingClientRect()
        const x = Math.min(clientX + 14, viewport.right - label.offsetWidth - 8)
        const y = Math.min(clientY + 20, viewport.bottom - label.offsetHeight - 8)
        label.style.translate = `${Math.round(x - bounds.left)}px ${Math.round(y - bounds.top)}px`
      }
    }
    unpointRef.current = () => point(null)
    let pending: { x: number; y: number } | null = null
    let looking = 0
    const look = () => {
      looking = 0
      if (!pending) return
      const { x, y } = pending
      pending = null
      point(!inspecting.current ? objectAt(x, y) : null, x, y)
    }
    let tracking = false
    const rest = () => {
      if (tracking) scene?.setPointer(0, 0)
      tracking = false
      pending = null
      point(null)
    }
    const move = (event: PointerEvent) => {
      if (lost || inspecting.current) return
      // Moving along the floating controls should neither pan nor wake the wallpaper.
      if (!(event.target instanceof Node) || !stageElement.contains(event.target)) {
        if (tracking) rest()
        return
      }
      tracking = true
      scene?.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1)
      pending = { x: event.clientX, y: event.clientY }
      if (!looking) looking = requestAnimationFrame(look)
    }
    const click = (event: MouseEvent) => {
      if (lost || inspecting.current) return
      const object = objectAt(event.clientX, event.clientY)
      if (!object) return
      if (object.target !== undefined) {
        point(null)
        onOpenRef.current(object.target, { cx: event.clientX, cy: event.clientY })
        return
      }
      // A thing of its own: it answers — and a few hearts say the cat liked that.
      if (!scene?.touch(object.node) || object.node !== 'cat') return
      const bounds = stageElement.getBoundingClientRect()
      for (let i = 0; i < 3; i++) {
        const heart = document.createElement('span')
        heart.className = 'room-heart'
        heart.textContent = '♥'
        heart.style.left = `${event.clientX - bounds.left + (i - 1) * 16}px`
        heart.style.top = `${event.clientY - bounds.top - 14}px`
        heart.style.animationDelay = `${i * 170}ms`
        heart.style.setProperty('--drift', `${(i - 1) * 14}px`)
        heart.addEventListener('animationend', () => heart.remove(), { once: true })
        stageElement.append(heart)
      }
    }
    // A mouse has the catcher under it by the time it clicks; a finger has not moved before it taps, and lands on the bare room.
    const tap = (event: MouseEvent) => {
      if (event.target === catcher || (event.target instanceof Element && event.target.hasAttribute('data-desktop'))) click(event)
    }
    // The keyboard's way to an object is its hotspot's button: focused, its object lights the same.
    const focus = (event: Event) => {
      const element = (event.target as Element | null)?.closest<HTMLElement>(ANCHORED)
      focused = event.type === 'focusout' || !element ? null : (pickOf(element.dataset.roomAnchor ?? '')?.node ?? null)
      light()
    }
    const settle = () => scene?.setStill(prefersStill())
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const battery = new MutationObserver(settle)

    createScene(sourceRef.current, {
      canvas,
      phase: phaseRef.current,
      onFrame: follow,
      onLost: (missing) => {
        if (cancelled) return
        lost = missing
        if (lost) {
          rest()
          scene?.setRunning(false)
        }
        setLive(!lost)
      },
      poster: POSTER !== null,
      eco: eco && POSTER === null,
    })
      .then((made) => {
        if (cancelled) {
          made.dispose()
          return
        }
        scene = made
        sceneRef.current = made
        if (import.meta.env.DEV) (window as unknown as { __room?: SceneHandle }).__room = made
        made.setStill(prefersStill())
        stageElement.addEventListener('focusin', focus)
        stageElement.addEventListener('focusout', focus)
        stageElement.addEventListener('click', tap)
        window.addEventListener('pointermove', move)
        document.documentElement.addEventListener('pointerleave', rest)
        motion.addEventListener('change', settle)
        battery.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] })
        setLive(true)
      })
      .catch((error: unknown) => {
        // The still picture underneath is the room, then.
        console.warn('[room] the 3D room could not start', error)
        canvas.remove()
      })

    return () => {
      cancelled = true
      cancelAnimationFrame(looking)
      stageElement.removeEventListener('focusin', focus)
      stageElement.removeEventListener('focusout', focus)
      stageElement.removeEventListener('click', tap)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', rest)
      motion.removeEventListener('change', settle)
      battery.disconnect()
      point(null)
      unpointRef.current = null
      scene?.dispose()
      sceneRef.current = null
      placeRef.current = null
      faceAtRef.current = null
      known.clear()
      canvas.remove()
      setLive(false)
      for (const element of stageElement.querySelectorAll<HTMLElement>(ANCHORED)) {
        element.style.translate = ''
        element.style.scale = ''
      }
      for (const heart of stageElement.querySelectorAll('.room-heart')) heart.remove()
    }
  }, [sourceKey, eco])

  // The canvas fills the window; the camera draws the part of the 16:9 picture that shows there.
  const width = stage ? stage.width + stage.left * 2 : 0
  const height = stage ? stage.height + stage.top * 2 : 0

  // While it draws, the scene says so, and where each module's panel will lie: a module opens on its
  // face (RoomOverlay) and the faces follow the camera (RoomFaces). Not drawing — not ready, the GPU
  // gone, the room closed — the page falls back to the picture's own measurements and the usual panel.
  useLayoutEffect(() => {
    const scene = sceneRef.current
    if (!live || !scene || !stage || width <= 0 || height <= 0) return
    scene.setView(stage, width, height)
    const panels: Record<string, PanelBox> = {}
    for (const target of scene.faces) {
      const box = scene.panelBox(target)
      if (box) panels[target] = box
    }
    useRoomScene.setState({ live: true, panels, place: placeRef.current, faceAt: faceAtRef.current })
    placeRef.current?.()
  }, [live, stage, width, height])
  useEffect(() => {
    if (!live) return
    return () => useRoomScene.setState({ live: false, panels: {}, place: null, faceAt: null })
  }, [live])

  useEffect(() => {
    if (live) sceneRef.current?.setPhase(shownPhase)
  }, [live, shownPhase])

  useEffect(() => {
    if (live) sceneRef.current?.setWeather(weather)
  }, [live, weather])

  // Before the page is painted with the panel on it: the panel starts on its object, never a frame at full size.
  useLayoutEffect(() => {
    if (!live) return
    sceneRef.current?.setFocus(open ?? preview ?? null, !!preview)
    placeRef.current?.()
    // Behind an open module nothing in the room is pointed at.
    if (open || preview) unpointRef.current?.()
  }, [live, open, preview])

  // Out of sight — the tab hidden, or a module at full screen over it — the room stops drawing.
  useEffect(() => {
    if (!live) return
    const apply = () => sceneRef.current?.setRunning(!covered && document.visibilityState === 'visible')
    apply()
    document.addEventListener('visibilitychange', apply)
    return () => document.removeEventListener('visibilitychange', apply)
  }, [live, covered])

  return (
    <>
      <div
        ref={hostRef}
        aria-hidden
        data-desktop=""
        className="pointer-events-none absolute transition-opacity duration-700"
        style={{ left: stage ? -stage.left : 0, top: stage ? -stage.top : 0, width, height, opacity: live ? 1 : 0 }}
      />
      {/* On while the pointer is over an object: then it is the room's, not bare desktop. */}
      <div ref={catcherRef} aria-hidden className="room-pick" />
      <span ref={labelRef} aria-hidden className="room-pick-label" />
    </>
  )
}
