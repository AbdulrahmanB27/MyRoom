/**
 * A short confetti burst — the one piece of pure celebration in the app.
 * Fired when something is genuinely finished (a task completed, a habit
 * checked off), never for ordinary saves.
 *
 * Deliberately dependency-free and self-cleaning: one shared canvas is
 * created on the first burst, reused by later ones, and removed as soon
 * as the last piece falls, so an idle app carries no cost at all.
 */

/** Module accents — the confetti is made of the app's own colors. */
const PALETTE_VARS = [
  '--color-ideas',
  '--color-habits',
  '--color-tasks',
  '--color-goals',
  '--color-quotes',
  '--color-schedule',
  '--color-calendar',
]
const FALLBACK = ['#a8770e', '#41845a', '#3d6cb4', '#7a58b8', '#a64940', '#40767f', '#a3476f']

const COUNT = 34
const GRAVITY = 1500 // px/s²
const DRAG = 0.86 // per second
const TTL = [0.75, 1.15] // seconds

interface Piece {
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  rot: number
  vrot: number
  color: string
  age: number
  ttl: number
}

let canvas: HTMLCanvasElement | null = null
let context: CanvasRenderingContext2D | null = null
let pieces: Piece[] = []
let frame = 0
let lastFrameAt = 0

function palette(): string[] {
  if (typeof getComputedStyle !== 'function') return FALLBACK
  const styles = getComputedStyle(document.documentElement)
  const colors = PALETTE_VARS.map((name) => styles.getPropertyValue(name).trim()).filter(Boolean)
  return colors.length > 0 ? colors : FALLBACK
}

function ensureCanvas(): CanvasRenderingContext2D | null {
  if (!canvas) {
    canvas = document.createElement('canvas')
    // Above every shell surface, including room overlays; never interactive.
    canvas.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999'
    canvas.setAttribute('aria-hidden', 'true')
    document.body.appendChild(canvas)
    context = canvas.getContext('2d')
  }
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.floor(window.innerWidth * ratio)
  const height = Math.floor(window.innerHeight * ratio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  context?.setTransform(ratio, 0, 0, ratio, 0, 0)
  return context
}

function teardown() {
  cancelAnimationFrame(frame)
  frame = 0
  pieces = []
  canvas?.remove()
  canvas = null
  context = null
}

function tick(now: number) {
  const ctx = context
  if (!ctx || !canvas) return teardown()
  const dt = Math.min((now - lastFrameAt) / 1000, 0.05)
  lastFrameAt = now
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  const drag = DRAG ** dt
  for (const piece of pieces) {
    piece.age += dt
    piece.vy += GRAVITY * dt
    piece.vx *= drag
    piece.x += piece.vx * dt
    piece.y += piece.vy * dt
    piece.rot += piece.vrot * dt

    const remaining = 1 - piece.age / piece.ttl
    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, remaining * 2.5))
    ctx.translate(piece.x, piece.y)
    ctx.rotate(piece.rot)
    // Squashing the height as it spins reads as a tumbling paper flake.
    ctx.fillStyle = piece.color
    ctx.fillRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h * Math.abs(Math.cos(piece.rot * 1.6)))
    ctx.restore()
  }

  pieces = pieces.filter((piece) => piece.age < piece.ttl && piece.y < window.innerHeight + 40)
  if (pieces.length === 0) return teardown()
  frame = requestAnimationFrame(tick)
}

/**
 * Bursts confetti from a point (defaults to the middle of the screen).
 * Honors prefers-reduced-motion by doing nothing at all.
 */
export function burstConfetti(origin?: { x: number; y: number }): void {
  if (typeof document === 'undefined' || typeof requestAnimationFrame !== 'function') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

  const ctx = ensureCanvas()
  if (!ctx) return
  const x = origin?.x ?? window.innerWidth / 2
  const y = origin?.y ?? window.innerHeight / 2
  const colors = palette()

  for (let i = 0; i < COUNT; i++) {
    // A cone pointing up: mostly vertical, fanning out to both sides.
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.7
    const speed = 260 + Math.random() * 340
    pieces.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      w: 5 + Math.random() * 5,
      h: 8 + Math.random() * 6,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 14,
      color: colors[i % colors.length],
      age: 0,
      ttl: TTL[0] + Math.random() * (TTL[1] - TTL[0]),
    })
  }

  if (frame === 0) {
    lastFrameAt = performance.now()
    frame = requestAnimationFrame(tick)
  }
}

/** Burst from an element's center — the control the user just clicked. */
export function burstConfettiFrom(element: Element | null | undefined): void {
  if (!element) return burstConfetti()
  const rect = element.getBoundingClientRect()
  burstConfetti({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
}
