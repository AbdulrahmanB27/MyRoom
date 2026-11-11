import { create } from 'zustand'
import { pingCompanion, type PingAuth } from '@/adapters/companion/companionApi'

/**
 * Boot-time companion discovery. The companion (docs/COMPANION.md) is a
 * local file-backed server; when it's running, every surface prefers it
 * over IndexedDB so browser, extension, and wallpaper share one dataset.
 * Production builds only — dev keeps its own IndexedDB sandbox.
 *
 * Over the Wi-Fi the companion asks for its sync password: this device
 * keeps it in localStorage (per origin, so the phone's saved key never
 * mixes with a wallpaper's) and sends it as a bearer token. Same-PC
 * callers are trusted without one.
 */

const COMPANION_PORT = 13180
const LOCALHOST_PROBE_MS = 400
// The page was just served by this origin, so an answer is coming —
// a sleepy phone radio on Wi-Fi deserves more patience than localhost.
const SAME_ORIGIN_PROBE_MS = 3000
// Booted without a companion: how often to look again for one starting up.
const WATCH_EVERY_MS = 10_000
const KEY_STORAGE = 'myroom.companion.key'
// The same rule the servers apply; anything else can't even be sent in a header.
const PASSWORD_SHAPE = /^[\x20-\x7e]{8,64}$/

/** Whether this device reached the companion on the same PC or over the network. */
export type CompanionAuth = 'local' | 'remote'

/** A live companion that won't serve this device until it presents the password. */
export interface LockedCompanion {
  /** '' = this page's origin. */
  base: string
  /** The device had a saved password and it no longer matches — it was changed on the host. */
  staleKey: boolean
  /** The host has sharing switched off (only a desktop-app companion still answers then). */
  sharingOff: boolean
}

export type UnlockResult = 'ok' | 'wrong' | 'unreachable' | 'off'

let companionUrl: string | undefined
let companionAuth: CompanionAuth | undefined
// The password this session sends. Kept here as well as in localStorage,
// which some browsers block — a just-accepted password must still work.
let companionKey: string | undefined
let locked: LockedCompanion | undefined

/** Set when detectCompanion found a live companion; '' = same origin. */
export function getCompanionUrl(): string | undefined {
  return companionUrl
}

export function getCompanionAuth(): CompanionAuth | undefined {
  return companionAuth
}

/** The password to send with data requests; only set for a remote companion. */
export function getCompanionKey(): string | undefined {
  return companionAuth === 'remote' ? companionKey : undefined
}

/** A companion still waiting for its sync password, if any. */
export function getLockedCompanion(): LockedCompanion | undefined {
  return locked
}

function readStoredKey(): string | undefined {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? undefined
  } catch {
    return undefined
  }
}

function storeKey(key: string): void {
  try {
    localStorage.setItem(KEY_STORAGE, key)
  } catch {
    // Storage blocked: companionKey still carries it for this session.
  }
}

/** Drop the saved password; the next boot asks for it again. */
export function forgetCompanionKey(): void {
  companionKey = undefined
  try {
    localStorage.removeItem(KEY_STORAGE)
  } catch {
    // nothing to forget
  }
}

/**
 * The PC this device paired with shows another PC's room now and won't
 * relay for a device that never had that room's password (docs/COMPANION.md
 * → "following"). `url`: that room's address, as the companion gave it.
 */
export const useCompanionFollows = create<{ follows: { url: string | undefined } | null }>()(() => ({ follows: null }))

/**
 * Called by the adapter on that answer (409, reason 'follows'). Only ever
 * meant for a device on the network: this PC's own pages are relayed, and
 * the screen would shut them out of their own Settings.
 */
export function handleCompanionFollows(url: string | undefined): void {
  if (companionAuth !== 'remote') return
  if (!useCompanionFollows.getState().follows) useCompanionFollows.setState({ follows: { url } })
}

/**
 * Called by the adapter when a request comes back 401: the password was
 * changed (or sharing switched off) on the host PC. Reboot — discovery
 * will find the saved password stale and say so on the unlock screen.
 */
export function handleCompanionUnauthorized(): void {
  window.location.reload()
}

function connect(base: string, auth: PingAuth): void {
  companionUrl = base
  companionAuth = auth === 'local' ? 'local' : 'remote'
  locked = undefined
  console.info(
    `MyRoom: connected to companion${base ? ` at ${base}` : ' (same origin)'}${
      companionAuth === 'remote' ? ' over the network' : ''
    } — data lives on disk.`,
  )
}

export async function detectCompanion(): Promise<void> {
  if (!import.meta.env.PROD) return
  companionKey = readStoredKey()
  const candidates: Array<[base: string, timeoutMs: number]> = []
  if (/^https?:$/.test(window.location.protocol)) candidates.push(['', SAME_ORIGIN_PROBE_MS]) // served by the companion itself?
  candidates.push([`http://127.0.0.1:${COMPANION_PORT}`, LOCALHOST_PROBE_MS])
  for (const [base, timeoutMs] of candidates) {
    const auth = await pingCompanion(base, companionKey, timeoutMs)
    if (auth === undefined) continue
    if (auth === 'required' || auth === 'off') {
      // Deliberately opened a shared room: ask for its password rather
      // than silently falling back to whatever lives on this device.
      locked = { base, staleKey: auth === 'required' && companionKey !== undefined, sharingOff: auth === 'off' }
      return
    }
    connect(base, auth)
    return
  }
}

/**
 * Booted on this device's own storage because no companion answered —
 * keep listening for one on this PC. At login a browser can restore its
 * tabs (or open the new tab) before the desktop app is up; without this,
 * that page would keep its own separate data for the whole session. When the
 * companion appears, the page reloads into it (storage is chosen at boot)
 * — straight away if nobody is looking or typing, otherwise at the next
 * moment they aren't.
 */
export function watchForCompanion(): void {
  if (!import.meta.env.PROD || companionUrl !== undefined || locked !== undefined) return
  const base = `http://127.0.0.1:${COMPANION_PORT}`
  const timer = window.setInterval(() => {
    void pingCompanion(base, undefined, LOCALHOST_PROBE_MS).then((auth) => {
      if (auth !== 'local' || isBusyHere()) return
      window.clearInterval(timer)
      console.info('MyRoom: the companion started — reloading onto its data.')
      window.location.reload()
    })
  }, WATCH_EVERY_MS)
}

/** Someone is typing into this page — a reload now would throw their words away. */
function isBusyHere(): boolean {
  if (document.visibilityState === 'hidden') return false
  const active = document.activeElement
  return active instanceof HTMLElement && (active.matches('input, textarea, select') || active.isContentEditable)
}

/** Try a password against the locked companion; on 'ok' it becomes this boot's storage. */
export async function unlockCompanion(password: string): Promise<UnlockResult> {
  if (locked === undefined) return 'unreachable'
  if (!PASSWORD_SHAPE.test(password)) return 'wrong'
  const auth = await pingCompanion(locked.base, password, SAME_ORIGIN_PROBE_MS)
  if (auth === undefined) return 'unreachable'
  if (auth === 'off') return 'off'
  if (auth === 'required') return 'wrong'
  companionKey = password
  storeKey(password)
  connect(locked.base, auth)
  return 'ok'
}

/**
 * Boot without the locked companion, for this session, on this browser's
 * own storage. (Not this device's own companion, if it has one: a page
 * served by another PC's companion may not talk to the local one — the
 * origin gate that keeps every other website out applies to it too.)
 */
export function skipLockedCompanion(): void {
  locked = undefined
}
