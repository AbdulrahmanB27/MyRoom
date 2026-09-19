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

export interface CompanionServer {
  server: Server
  flush(): void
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
}): CompanionServer
