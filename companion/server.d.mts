import type { Server } from 'node:http'

export declare const DEFAULT_PORT: number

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
  /** Force LAN sharing for this run; unset reads companion.json. */
  lan?: boolean
}): CompanionServer
