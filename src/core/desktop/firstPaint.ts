import { HOST_READY_EVENT, hasHost, tellHost } from './host'

/**
 * Tell the desktop app once this page has drawn its first real frame, so a
 * wallpaper window it put up hidden — a new layer, a re-attach, a reload —
 * is shown only then (desktop/src-tauri/src/wallpaper.rs, `Reveal`). Shown
 * at once, a new window went from nothing to the room's loading background
 * (`bg-room-bg`, the brown) and only then to the room.
 *
 * A real frame is:
 * - on the room (`#/room`): its artwork up — an image or video covering
 *   most of the screen, decoded — or, in clear mode, what lies behind the
 *   modules decided (`<html data-backdrop>`: see-through, the quiet
 *   gradient, or the borrowed desktop picture once it has loaded). A live
 *   wallpaper's own document signals when it is ready. The room's calm blank while its settings load is neither, so it waits;
 * - anywhere else in the app: as soon as something is rendered;
 * - always with every image and video on screen loaded and the fonts in.
 *
 * Then two animation frames, so the frame is on screen — unless the page
 * is hidden (its window is, while it waits), which gets none: its next
 * frame, once shown, is already the real one. The host shows the window
 * anyway after a few seconds, so a page that never settles (a room that
 * cannot reach its settings) is not kept out of sight.
 */

/**
 * How often to look again besides the events that may settle it, and when
 * to stop: long after the host has shown the window anyway. On a page no
 * host ever speaks to, each look stops at "no binding" and costs nothing.
 */
const POLL_MS = 250
const GIVE_UP_MS = 30_000
/** The two frames are waited for this long at most: a visible page whose window is not drawn gets none. */
const FRAME_WAIT_MS = 300
/** What counts as covering: this share of the viewport. */
const COVERS = 0.5
const ROOM_ROUTE = /^#\/room(\/|\?|$)/

/** Images whose decode has finished (or failed), and those asked to. */
const decoded = new WeakSet<HTMLImageElement>()
const decoding = new WeakSet<HTMLImageElement>()

function onScreen(element: Element): DOMRect | null {
  const rect = element.getBoundingClientRect()
  const sized = rect.width > 0 && rect.height > 0
  const inside = rect.right > 0 && rect.bottom > 0 && rect.left < innerWidth && rect.top < innerHeight
  return sized && inside ? rect : null
}

/** Loaded and decoded — or broken: nothing more is coming. `recheck` runs when a decode ends. */
function mediaReady(media: HTMLImageElement | HTMLVideoElement, recheck: () => void): boolean {
  if (media instanceof HTMLVideoElement) return hasFrame(media) || media.error !== null
  if (!media.complete) return false
  if (media.naturalWidth === 0 || decoded.has(media)) return true
  if (!decoding.has(media)) {
    // A large image can be decoded off the main thread, after the frame
    // that first lays it out: decoded first, so that frame has it.
    decoding.add(media)
    const done = () => {
      decoded.add(media)
      recheck()
    }
    media.decode().then(done, done)
  }
  return false
}

function hasFrame(video: HTMLVideoElement): boolean {
  return video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
}

function shows(media: HTMLImageElement | HTMLVideoElement): boolean {
  return media instanceof HTMLVideoElement ? hasFrame(media) : media.naturalWidth > 0
}

/** Whether what the page shows now is its real frame (see above). */
function settled(recheck: () => void): boolean {
  if (!document.getElementById('root')?.firstElementChild) return false
  if (document.fonts.status !== 'loaded') return false
  let ready = true
  let art = false
  for (const media of document.querySelectorAll<HTMLImageElement | HTMLVideoElement>('img, video')) {
    const rect = onScreen(media)
    if (!rect) continue
    if (!mediaReady(media, recheck)) ready = false
    else if (shows(media) && rect.width * rect.height >= innerWidth * innerHeight * COVERS) art = true
  }
  if (!ready) return false
  if (!ROOM_ROUTE.test(location.hash)) return true
  if (document.querySelector('[data-live-wallpaper-checking]')) return false
  const liveFrame = document.querySelector<HTMLIFrameElement>('iframe[data-live-wallpaper]')
  if (liveFrame) {
    const rect = onScreen(liveFrame)
    return liveFrame.dataset.liveWallpaperReady === 'true' && rect !== null &&
      rect.width * rect.height >= innerWidth * innerHeight * COVERS
  }
  const backdrop = document.documentElement.dataset.backdrop
  return backdrop === 'see-through' || backdrop === 'quiet' || art
}

/** Two animation frames (true), or the wait running out first (false). */
function twoFrames(): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(false), FRAME_WAIT_MS)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        window.clearTimeout(timer)
        resolve(true)
      }),
    )
  })
}

/**
 * Watch for the first real frame and tell the host, once. Looked at again
 * on every change that could settle it — the DOM, a load, a decode, the
 * fonts, the binding arriving — and every `POLL_MS` besides. Stops by
 * itself (told, or after `GIVE_UP_MS`); returns the stop.
 */
export function watchFirstPaint(): () => void {
  const started = Date.now()
  let stopped = false
  let busy = false
  let poll: number | undefined
  const observer = new MutationObserver(() => check())

  const stop = () => {
    stopped = true
    window.clearTimeout(poll)
    observer.disconnect()
    document.removeEventListener('load', check, true)
    document.removeEventListener('loadeddata', check, true)
    window.removeEventListener(HOST_READY_EVENT, check)
    document.fonts.removeEventListener('loadingdone', check)
  }

  function check() {
    if (stopped || busy) return
    if (!hasHost() || !settled(check)) return
    busy = true
    void (document.visibilityState === 'visible' ? twoFrames() : Promise.resolve(false)).then((frames) => {
      busy = false
      if (stopped) return
      if (!settled(check)) return
      tellHost({ myroom: 'painted', visibility: document.visibilityState, frames })
      stop()
    })
  }

  function tick() {
    if (stopped) return
    if (Date.now() - started >= GIVE_UP_MS) return stop()
    check()
    poll = window.setTimeout(tick, POLL_MS)
  }

  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['data-backdrop', 'data-live-wallpaper-ready', 'src'],
  })
  // Image loads and video data don't bubble; caught on the way down — at
  // the document, which an element's load event never passes beyond.
  document.addEventListener('load', check, true)
  document.addEventListener('loadeddata', check, true)
  window.addEventListener(HOST_READY_EVENT, check)
  document.fonts.addEventListener('loadingdone', check)
  tick()
  return stop
}
