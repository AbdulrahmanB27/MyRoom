/**
 * When a 3D room draws. A wallpaper is on all day, so: fewer frames
 * while nothing happens but the room's own life, every frame only while
 * something moves; none at all while it holds still (reduce motion, the
 * desktop app on battery) except when asked, and none while it can't be
 * seen. A screen the GPU can't keep up with gets fewer pixels, for good.
 * The Study Loft's scene and an uploaded model's share it.
 */
export interface FrameLoopOptions {
  /** Lower ambient cadence and limit pixel density. */
  eco?: boolean
  /** Draw a frame, `dt` seconds on from the last. True while the camera is on a journey: every frame is wanted until it ends. */
  step(now: number, dt: number): boolean
  /** Something wants every frame for now (a fade, an animation). */
  busy(): boolean
  /** There is something to draw on (a size has been set). */
  ready(): boolean
  /** The GPU can't keep up: `cap` is the most pixels per CSS pixel to draw at from now on. */
  onSlow(cap: number): void
  /** Draw calls of the last frame, for `stats`. */
  calls(): number
  /** How often (ms) a still room draws anyway, to keep a clock right. 0: only when asked. */
  stillEvery: number
}

export interface FrameLoop {
  /** Frames drawn and the milliseconds they took, for measuring (docs/DEVELOPING.md). */
  stats: { frames: number; ms: number; calls: number }
  ratioCap(): number
  /** Something moved (the pointer): every frame for a moment. */
  nudge(): void
  /** One frame now: all a still room draws, and what a running one draws first. */
  renderOnce(): void
  /**
   * Something changed: every frame for a moment — or, in a room that
   * draws no frames of its own just now, one frame at once (`settle`
   * first: no animation will run to get there).
   */
  wake(settle?: () => void): void
  /** (Re)start drawing as the room is now: running or not, still or not. */
  schedule(): void
  /** True when that is a change. */
  setStill(still: boolean): boolean
  setRunning(running: boolean): boolean
  dispose(): void
}

export function createFrameLoop(options: FrameLoopOptions): FrameLoop {
  const stats = { frames: 0, ms: 0, calls: 0 }
  let disposed = false
  let running = true
  let still = false
  let raf = 0
  let timer = 0
  let lastRender = 0
  let lastInput = -1e9
  let slow = 0
  let ratioCap = options.eco ? 1 : 2
  let due = 0
  let lastPeriod = 0

  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    if (!options.ready()) return
    const since = Math.max(0, now - lastRender)
    const lively = now - lastInput < 1600 || options.busy()
    // Carry the deadline forward. Counting from the last RAF callback would
    // turn 60 fps into 48 on a 144 Hz display. React immediately to input.
    const period = 1000 / (lively ? 60 : options.eco ? 12 : 30)
    if (period >= lastPeriod && now + 0.5 < due) return
    const steady = period === lastPeriod
    due = steady && now - due < period ? due + period : now + period
    lastPeriod = period
    const dt = Math.min(0.1, since / 1000)
    lastRender = now
    const before = performance.now()
    // The idle drift is not a journey: only a real move keeps every frame coming.
    if (options.step(now, dt)) lastInput = Math.max(lastInput, now - 1400)
    stats.frames += 1
    stats.ms += performance.now() - before
    stats.calls = options.calls()
    // A screen this GPU can't keep up with (under 25 frames a second while moving) gets fewer pixels, for good.
    if (steady && lively && since < 500) {
      slow = since > 40 ? slow + 1 : Math.max(0, slow - 1)
      if (slow > 45 && ratioCap > 0.75) {
        ratioCap = Math.max(0.75, ratioCap - 0.5)
        slow = 0
        options.onSlow(ratioCap)
      }
    }
  }

  function renderOnce() {
    if (disposed || !running || !options.ready()) return
    options.step(performance.now(), 0.016)
  }

  function schedule() {
    cancelAnimationFrame(raf)
    clearInterval(timer)
    due = lastPeriod = slow = 0
    if (disposed) return
    if (running && !still) raf = requestAnimationFrame(frame)
    else if (running && options.stillEvery > 0) timer = window.setInterval(renderOnce, options.stillEvery)
  }

  return {
    stats,
    ratioCap: () => ratioCap,
    nudge() {
      lastInput = performance.now()
    },
    renderOnce,
    wake(settle) {
      lastInput = performance.now()
      if (still || !running) {
        settle?.()
        renderOnce()
      }
    },
    schedule,
    setStill(next) {
      if (still === next) return false
      still = next
      schedule()
      return true
    },
    setRunning(next) {
      if (running === next) return false
      running = next
      lastRender = performance.now()
      schedule()
      return true
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      clearInterval(timer)
    },
  }
}
