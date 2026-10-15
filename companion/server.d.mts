import type { NetworkInterfaceInfo } from 'node:os'
import type { Server } from 'node:http'

export declare const DEFAULT_PORT: number
export declare const PASSWORD_MIN_LENGTH: number
export declare const PASSWORD_MAX_LENGTH: number
/** Human wording of the password rule, as used in the 400 error. */
export declare const PASSWORD_RULE: string

/** A readable pairing code like `k7mq-x2pd`. */
export declare function generatePassword(): string
/** True for loopback peer addresses (IPv4, IPv6, IPv4-mapped IPv6). */
export declare function isLoopbackAddress(address: unknown): boolean
/** Trimmed printable-ASCII password within the length bounds, or undefined if unusable. */
export declare function normalizePassword(value: unknown): string | undefined
/** Host header names the companion answers to (localhost, IP literals, `.local`, bare names). */
export declare function isTrustedHost(hostHeader: unknown): boolean
/** Whether a browser Origin (undefined = not a browser) may talk to the API at this Host. */
export declare function isAllowedOrigin(origin: unknown, hostHeader: unknown): boolean
/** `http://host:port` for a typed companion address (port defaults to 13180), or undefined. */
export declare function normalizeFollowUrl(value: unknown): string | undefined

/** A record as the companions store it: an object with an id (and, from the app, an `updatedAt`). */
export interface StoredRecord {
  id: string
  updatedAt?: string
  [field: string]: unknown
}
/** A write made to a follower's copy of its room while that room was away, queued for it. */
export interface QueuedChange {
  seq: number
  collection: string
  id: string
  /** null for a delete. */
  entity: StoredRecord | null
  /** The record as the room last had it; null: it had none. */
  was: StoredRecord | null
  /** A record sent for it whose answer never came (it may have landed), else null. */
  sent: StoredRecord | null
}
/** Queue a change: one entry per record (its `was` and `sent` kept), a record made and deleted while away dropped unless it may have landed; `sending` (a seq) is left alone. */
export declare function queueChange(queue: QueuedChange[], change: QueuedChange, sending: number | undefined): void
/** What a queued change sends once the room is back, given its record there now (null: none). */
export declare function planFor(change: QueuedChange, theirs: StoredRecord | null): { put: StoredRecord } | 'delete' | 'skip'
/** Fields that belong together when two copies of a room are merged (companion/coupled-fields.json, overlapping groups joined). */
export declare const COUPLED_FIELDS: string[][]

/** One of this PC's IPv4 addresses, the network (adapter) it is on, and its prefix length. */
export interface OwnAddressInfo {
  address: string
  network: string
  prefix: number
}
/**
 * This PC's IPv4 addresses without loopback or 169.254, private LAN ranges
 * first (192.168, 10, 172.16/12), then public, then Tailscale's 100.64/10,
 * virtual switches last; ties in interface order. Defaults to `os.networkInterfaces()`.
 */
export declare function ownAddresses(interfaces?: Record<string, NetworkInterfaceInfo[] | undefined>): OwnAddressInfo[]
/**
 * IPs a discovery sweep probes: each private (RFC 1918) subnet's hosts, at
 * most the /24 around the address; /31, /32, public networks, virtual
 * switches (`network` like "vEthernet (WSL)") and own addresses excluded.
 */
export declare function sweepCandidates(addresses: { address: string; prefix: number; network?: string }[]): string[]

/** The IPv4 address of each of this user's own online devices (not shared-in nodes) in `tailscale status --json` output. */
export declare function tailscalePeerAddresses(status: unknown): string[]

/** The image type a file's first bytes announce (JPEG, PNG, WebP, BMP), or undefined. Any Uint8Array, a Buffer included. */
export declare function sniffImageType(
  head: Uint8Array | undefined,
): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/bmp' | undefined

export interface CompanionServer {
  server: Server
  flush(): void
  /** Write the copy of a followed room (followed.json) now, if it has changes waiting. */
  flushCopy(): void
  start(): Promise<{ port: number }>
  stop(): Promise<void>
}

export declare function createCompanionServer(options?: {
  port?: number
  host?: string
  dataFile?: string
  staticDir?: string
  /** Force LAN sharing for this run without changing the saved preference; unset reads companion.json. */
  lan?: boolean
  /**
   * Tests only: the base URLs (`http://127.0.0.1:54321`) GET /api/discover
   * probes instead of sweeping this PC's subnets. This server itself is
   * still left out of the results.
   */
  discoverCandidates?: () => string[]
  /**
   * The picture GET /api/desktop-picture serves to this PC (clear mode).
   * Defaults to Windows' own copy of the desktop wallpaper,
   * `%APPDATA%\Microsoft\Windows\Themes\TranscodedWallpaper`; none off Windows.
   */
  desktopPictureFile?: string
}): CompanionServer
