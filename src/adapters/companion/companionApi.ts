/**
 * The companion's non-data endpoints — discovery and the sharing controls
 * (docs/COMPANION.md). Together with companionStorage.ts this file is the
 * client side of the wire contract both servers implement; change all three
 * together.
 */

/** What `/api/ping` says about this caller: same PC, paired, still owes the password, or sharing is off. */
export type PingAuth = 'local' | 'ok' | 'required' | 'off'

/** One of this PC's own addresses, and the network it is on ("Wi-Fi", "Tailscale", …). */
export interface OwnAddress {
  address: string
  network: string
}

export interface SharingState {
  lan: boolean
  urls: string[]
  /** Generated when sharing first turns on; kept across toggles. */
  password?: string
  /** This PC's name, as other devices will see it listed. */
  name?: string
  /** This PC's own IPv4 addresses — always, sharing or not — the one other devices usually need first. */
  addresses?: OwnAddress[]
  /** The port the companion serves on (13180). */
  port?: number
  /** The desktop app can ask Windows to let MyRoom through the firewall (POST /api/firewall). */
  firewall?: boolean
  /** Only from desktop apps before 0.1.2, which applied a sharing change on the next launch. */
  restart?: boolean
}

export interface SharingUpdate {
  lan?: boolean
  password?: string
  regenerate?: true
}

/**
 * Why joining another PC's room failed — each has its own advice for the
 * person at the keyboard (see the Sync settings).
 */
export type FollowFailure =
  | 'bad-address'
  | 'bad-password'
  | 'self'
  | 'unreachable'
  | 'not-myroom'
  | 'host-name'
  | 'wrong-password'
  | 'sharing-off'
  | 'merge-failed'
  | 'is-follower'
  /** Joining that room would drop changes this PC still keeps for another (ask, then `dropKept`). */
  | 'drops-kept'

/**
 * The companion refused a sharing or following change. `message` is its
 * own wording (e.g. the password rule); `reason`, when present, says which
 * kind of refusal it was (a FollowFailure, or 'cancelled' / 'failed' from
 * the firewall helper).
 */
export class SharingError extends Error {
  constructor(
    message: string,
    readonly reason?: string,
  ) {
    super(message)
  }
}

/** Which other PC's room this companion relays to; null = its own data. */
export interface FollowState {
  url: string | null
  /** The followed PC's name, from its answer. */
  name?: string
  /** Whether the followed PC answered just now, took the stored code, and shows its own room. */
  reachable?: boolean
  /** When it isn't: why (its code changed, sharing is off, it follows another PC, it's unreachable…). */
  problem?: FollowFailure
  /**
   * Joining: how many of this PC's own records went into that room. Asked
   * while following: whether this PC's own room was added to it already
   * (once per follow).
   */
  merged?: number | boolean
  /**
   * Changes made on this PC while that room was away, not yet sent to it:
   * this PC carries on with its copy of the room meanwhile, and sends them
   * as soon as it answers (docs/COMPANION.md → "Following").
   */
  pending?: number
  /**
   * Whether this PC has a copy of that room to carry on with (it has reached
   * it at least once since joining). Absent from companions before 0.1.10,
   * which have none.
   */
  copy?: boolean
  /**
   * Not following: the room whose changes this PC still keeps (made while it
   * was away, then this PC went home) — with `pending`, how many. Joining
   * that room again sends them; joining another drops them.
   */
  kept?: { url?: string; name?: string }
}

/** A PC on this network that is sharing its room. */
export interface DiscoveredRoom {
  /** `http://<ip>:13180` — what joining it takes, with its sync password. */
  url: string
  name: string
  /** It shows another PC's room itself, so it can't be joined. */
  following: boolean
  /** How it was reached: this PC's network ("Wi-Fi", …) or "Tailscale". Absent from older companions. */
  network?: string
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
 * `merge`: first add this PC's own records to that room (never its
 * settings, never a record it already has).
 */
export async function updateFollow(
  base: string,
  target: { url: string; password: string; merge?: boolean; dropKept?: boolean } | null,
): Promise<FollowState> {
  const response = await fetch(`${base}/api/follow`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(target ?? { url: null }),
  })
  const body = (await response.json()) as FollowState & { error?: string; reason?: FollowFailure }
  if (!response.ok) throw new SharingError(body.error ?? `companion /api/follow: HTTP ${response.status}`, body.reason)
  return body
}

/**
 * While following: add this PC's own records to the room it shows (the
 * same merge as joining with `merge`). Resolves to how many went over.
 */
export async function mergeIntoFollowed(base: string): Promise<number> {
  const response = await fetch(`${base}/api/follow/merge`, { method: 'POST' })
  const body = (await response.json().catch(() => ({}))) as { merged?: number; error?: string; reason?: string }
  if (!response.ok) throw new SharingError(body.error ?? `companion /api/follow/merge: HTTP ${response.status}`, body.reason)
  return body.merged ?? 0
}

/**
 * Ask this PC's companion to look for other PCs sharing a room on the
 * local network (it sweeps its own subnet; a second or so).
 */
export async function discoverRooms(base: string): Promise<DiscoveredRoom[]> {
  // A sweep takes a second or two; never leave the card spinning forever.
  const response = await fetch(`${base}/api/discover`, { signal: AbortSignal.timeout(20_000) })
  if (!response.ok) throw new SharingError(`companion /api/discover: HTTP ${response.status}`)
  return ((await response.json()) as { found: DiscoveredRoom[] }).found
}

/**
 * Have the desktop app ask Windows (one administrator confirmation) to let
 * other devices reach MyRoom through the firewall. Rejects with reason
 * 'cancelled' when that confirmation is declined.
 */
export async function allowThroughFirewall(base: string): Promise<void> {
  const response = await fetch(`${base}/api/firewall`, { method: 'POST' })
  if (response.ok) return
  const body = (await response.json().catch(() => ({}))) as { error?: string; reason?: string }
  throw new SharingError(body.error ?? `companion /api/firewall: HTTP ${response.status}`, body.reason)
}

/**
 * This PC's desktop picture, as the companion sees it (clear mode). Only
 * ever answered to this PC; `available: false` when Windows shows no
 * picture MyRoom can draw (or the companion is not on Windows), and with
 * `outdated` when the companion predates the route and can't lend one at all.
 */
export type DesktopPictureInfo =
  | { available: true; version: string; type: string }
  | { available: false; outdated?: true }

export async function getDesktopPicture(base: string): Promise<DesktopPictureInfo> {
  const response = await fetch(`${base}/api/desktop-picture`, { signal: AbortSignal.timeout(5_000) })
  // An older companion has no such route: no picture until it is updated.
  if (response.status === 404) return { available: false, outdated: true }
  if (!response.ok) throw new Error(`companion /api/desktop-picture: HTTP ${response.status}`)
  return (await response.json()) as DesktopPictureInfo
}

/**
 * Where the picture of one version lives. Drawn with a plain <img>, so no
 * Origin travels with it; a URL naming the version is cached for good.
 */
export function desktopPictureUrl(base: string, version: string): string {
  return `${base}/api/desktop-picture/image?v=${encodeURIComponent(version)}`
}

/**
 * The desktop app's reminders (docs/COMPANION.md → "Reminders"): pages
 * plan what to say and when, the app keeps the plan and raises each
 * notification once. Only ever answered to this PC.
 */
export interface RemindersState {
  /** This PC's choice, kept by the app for every page on it (features/reminders reads it). */
  prefs: unknown
  /**
   * Bumped by every write to the data and every change of the choice. A
   * plan names the one it was made against, so the app knows a plan made
   * before a change from one made after it.
   */
  rev: number
}

/** A notification as the app keeps it (features/reminders/plan.ts, `PlannedReminder`). */
export interface ReminderEntry {
  id: string
  at: number
  until: number
  title: string
  body: string
  path: string
}

/**
 * This PC's reminders as the desktop app has them — or undefined when
 * this companion raises none: the Node script (which says `supported:
 * false`), or a desktop app from before reminders (which has no such route).
 */
export async function getReminders(base: string): Promise<RemindersState | undefined> {
  const response = await fetch(`${base}/api/reminders`, { signal: AbortSignal.timeout(5_000) })
  if (response.status === 404) return undefined
  if (!response.ok) throw new Error(`companion /api/reminders: HTTP ${response.status}`)
  const state = (await response.json()) as Partial<RemindersState> & { supported?: boolean }
  return state.supported === true && typeof state.rev === 'number' ? { prefs: state.prefs, rev: state.rev } : undefined
}

/** Keep this PC's choice; the app stops or starts raising at once. */
export async function saveReminderPrefs(base: string, prefs: object): Promise<RemindersState> {
  const response = await fetch(`${base}/api/reminders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prefs }),
  })
  if (!response.ok) throw new Error(`companion /api/reminders: HTTP ${response.status}`)
  return (await response.json()) as RemindersState
}

/** Hand the app a plan, made against the data as it was at `rev`. It replaces the one before. */
export async function putReminderPlan(base: string, plan: { rev: number; entries: ReminderEntry[] }): Promise<void> {
  const response = await fetch(`${base}/api/reminders/plan`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(plan),
  })
  if (!response.ok) throw new Error(`companion /api/reminders/plan: HTTP ${response.status}`)
}

/** The desktop app's shortcut for the dock over your windows, on this PC. */
export interface DockShortcut {
  on: boolean
  /** 'Ctrl+Alt+M'. */
  keys: string
  /** Another app has those keys: MyRoom couldn't have them. */
  taken: boolean
  /** In the answer to a change: keys another app has, asked for and not kept — `keys` are still the ones before. */
  refused?: string
}

/** This PC's dock shortcut — or undefined when this companion has none: the Node script, or a desktop app from before it. */
export async function getDockShortcut(base: string): Promise<DockShortcut | undefined> {
  const response = await fetch(`${base}/api/dock`, { signal: AbortSignal.timeout(5_000) })
  if (response.status === 404) return undefined
  if (!response.ok) throw new Error(`companion /api/dock: HTTP ${response.status}`)
  return (await response.json()) as DockShortcut
}

/** Change it; the answer says whether the keys were free. */
export async function saveDockShortcut(base: string, change: Partial<Pick<DockShortcut, 'on' | 'keys'>>): Promise<DockShortcut> {
  const response = await fetch(`${base}/api/dock`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(change),
  })
  if (!response.ok) throw new Error(`companion /api/dock: HTTP ${response.status}`)
  return (await response.json()) as DockShortcut
}

/** The desktop app keeping itself up to date, on this PC. */
export interface UpdateState {
  version: string
  /** Installs a newer version by itself, at a quiet moment. */
  auto: boolean
  phase: 'idle' | 'checking' | 'downloading' | 'ready' | 'installing'
  /** The newer version whose installer is here. */
  ready: string | null
  /** It was tried before and did not take. */
  failed: boolean
  checkedAt: number | null
  /**
   * Why the last look came to nothing: the releases are private and this
   * PC has no GitHub CLI ('private'), it is there but signed out
   * ('signed-out') or its account can't see them ('no-access');
   * 'offline'; or in words.
   */
  problem: string | null
}

export interface UpdateAsk {
  auto?: boolean
  check?: boolean
  install?: boolean
}

/** Where this PC's app stands — or undefined when it doesn't update itself: the Node script, or a desktop app from before it did. */
export async function getUpdates(base: string): Promise<UpdateState | undefined> {
  const response = await fetch(`${base}/api/updates`, { signal: AbortSignal.timeout(5_000) })
  if (response.status === 404) return undefined
  if (!response.ok) throw new Error(`companion /api/updates: HTTP ${response.status}`)
  return (await response.json()) as UpdateState
}

export async function askUpdates(base: string, ask: UpdateAsk): Promise<UpdateState> {
  const response = await fetch(`${base}/api/updates`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(ask),
    signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok) throw new Error(`companion /api/updates: HTTP ${response.status}`)
  return (await response.json()) as UpdateState
}

/** Have the app raise one notification now, to see what they look like. */
export async function testReminder(base: string): Promise<void> {
  const response = await fetch(`${base}/api/reminders/test`, { method: 'POST' })
  if (!response.ok) throw new Error(`companion /api/reminders/test: HTTP ${response.status}`)
}
