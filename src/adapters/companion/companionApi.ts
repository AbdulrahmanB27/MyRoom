/**
 * The companion's non-data endpoints — discovery and the sharing controls
 * (docs/COMPANION.md). Together with companionStorage.ts this file is the
 * client side of the wire contract both servers implement; change all three
 * together.
 */

/** What `/api/ping` says about this caller: same PC, paired, still owes the password, or sharing is off. */
export type PingAuth = 'local' | 'ok' | 'required' | 'off'

export interface SharingState {
  lan: boolean
  urls: string[]
  /** Generated when sharing first turns on; kept across toggles. */
  password?: string
  /** Set by the desktop app, which applies a bind change on next launch. */
  restart?: boolean
}

export interface SharingUpdate {
  lan?: boolean
  password?: string
  regenerate?: true
}

/** The companion refused a sharing change; `message` is its own wording (e.g. the password rule). */
export class SharingError extends Error {}

/** Which other PC's room this companion relays to; null = its own data. */
export interface FollowState {
  url: string | null
}

const bearer = (key: string | undefined): HeadersInit | undefined => (key ? { authorization: `Bearer ${key}` } : undefined)

/**
 * Probe a base URL ('' = this origin) for a companion. Resolves to its
 * answer about this caller, or undefined when nothing answered in time
 * or whatever answered isn't a companion.
 */
export async function pingCompanion(base: string, key: string | undefined, timeoutMs: number): Promise<PingAuth | undefined> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(`${base}/api/ping`, { signal: controller.signal, headers: bearer(key) })
    if (!response.ok) return undefined
    const body = (await response.json()) as { app?: string; auth?: PingAuth }
    if (body.app !== 'myroom-companion') return undefined
    // Older companions answer without `auth`; they only ever listened on localhost.
    return body.auth ?? 'local'
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

export async function getSharing(base: string): Promise<SharingState> {
  const response = await fetch(`${base}/api/lan`)
  if (!response.ok) throw new SharingError(`companion /api/lan: HTTP ${response.status}`)
  return (await response.json()) as SharingState
}

export async function updateSharing(base: string, update: SharingUpdate): Promise<SharingState> {
  const response = await fetch(`${base}/api/lan`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(update),
  })
  const body = (await response.json()) as SharingState & { error?: string }
  if (!response.ok) throw new SharingError(body.error ?? `companion /api/lan: HTTP ${response.status}`)
  return body
}

export async function getFollow(base: string): Promise<FollowState> {
  const response = await fetch(`${base}/api/follow`)
  if (!response.ok) throw new SharingError(`companion /api/follow: HTTP ${response.status}`)
  return (await response.json()) as FollowState
}

/**
 * Point this companion at another PC's room (`url` + its sync password),
 * or back at its own data (`null`). The companion checks the other PC
 * answers with that password before agreeing; a refusal carries its reason.
 */
export async function updateFollow(base: string, target: { url: string; password: string } | null): Promise<FollowState> {
  const response = await fetch(`${base}/api/follow`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(target ?? { url: null }),
  })
  const body = (await response.json()) as FollowState & { error?: string }
  if (!response.ok) throw new SharingError(body.error ?? `companion /api/follow: HTTP ${response.status}`)
  return body
}
