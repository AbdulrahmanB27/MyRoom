import type { StorageInterface } from '@/core/types'
import type { PlannerSync } from '@/core/types/plannerSync'
import { providers, sources, type Connection, type Request, type Service, type Source } from './provider'
import { accountKey, permissionsFor, type DeviceStorage } from './permissions'
import { collection, commit, review, scopeOf, type Context, type Link, type Review } from './sync'

export const interval = 5 * 60_000
export const reportEvent = 'myroom-sync-status'
const prefix = 'myroom.sync.v1.'

export type Accounts = Partial<Record<Connection, string>>
export interface Report {
  scope: string
  checked: number
  conflicts: number
  approvals: number
  paused: number
  changed?: number
  error?: string
}

export function reportsFor(device: DeviceStorage, owner: string): Report[] {
  try {
    const stored = JSON.parse(device.getItem(prefix + 'status.' + owner) ?? '[]')
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}

// The device remembers counts, opaque scopes and generic errors, never account IDs or planner content.
function publish(device: DeviceStorage, owner: string, reports: Report[]) {
  device.setItem(prefix + 'status.' + owner, JSON.stringify(reports))
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(reportEvent))
}

function report(scope: string, preview?: Review): Report {
  const pairs = preview?.pairs ?? []
  return {
    scope, checked: Date.now(),
    conflicts: pairs.filter((pair) => pair.state === 'conflict').length,
    approvals: pairs.filter((pair) => pair.state === 'approval').length,
    paused: pairs.filter((pair) => pair.state === 'paused').length,
  }
}

export async function recordReview(device: DeviceStorage, source: Source, preview: Review) {
  const owner = await accountKey(source.service, source.account)
  const scope = await scopeOf(source)
  const reports = reportsFor(device, owner).filter((entry) => entry.scope && entry.scope !== scope)
  if (preview.pairs.length) reports.push(report(scope, preview))
  publish(device, owner, reports)
}

function reason(error: unknown): string {
  switch ((error as { status?: number })?.status) {
    case 401: return 'Reconnect this account.'
    case 403: return 'Check permissions for this account and list.'
    case 404: return 'Check whether this list still exists.'
    case 429: return 'The service is busy. MyRoom will retry later.'
    default: return 'Could not finish syncing. Review the latest copies before retrying.'
  }
}

interface Dependencies {
  storage: StorageInterface
  device: DeviceStorage
  accounts: Accounts
  request: Request
  planner: (id: 'calendar' | 'tasks') => PlannerSync | undefined
  active: () => boolean
  /** Confirms this is still the host PC and the expected account is still enabled. */
  authorized: (connection: Connection, account: string) => Promise<boolean>
  force?: boolean
}

async function syncScope(context: Context, scope: string) {
  const preview = await review(context)
  const status = report(scope, preview)
  for (const pair of preview.pairs) {
    if (!context.active?.()) break
    if (pair.state !== 'push' && pair.state !== 'pull' && pair.state !== 'align') continue
    try {
      await commit(context, { type: pair.state, pair })
      status.changed = (status.changed ?? 0) + 1
    } catch (e) {
      status.error = reason(e)
      // Don't keep sending work after authentication, network or quota failures.
      break
    }
  }
  return status
}

/**
 * Resolve stored scopes against the connected account's own writable lists.
 * Never construct a network path from a planner backup's list or account ID.
 */
export async function runBackground(deps: Dependencies): Promise<boolean> {
  const { storage, device, accounts, request, active, authorized, force } = deps
  const permissions = permissionsFor(() => device)
  const links = await storage.store<Link>(collection).list()
  const entries = await Promise.all(links.map(async (link) => ({ link, owner: await permissions.owner(link) })))
  let ok = true
  for (const service of Object.keys(providers) as Service[]) {
    if (!active()) return false
    const { connection, module } = providers[service]
    const account = accounts[connection]
    const planner = deps.planner(module)
    if (!account || !planner) continue
    const owner = await accountKey(service, account)
    const stamp = prefix + 'checked.' + owner
    const elapsed = Date.now() - Number(device.getItem(stamp))
    if (elapsed >= 0 && elapsed < (force ? 10_000 : interval - 10_000)) continue
    const relevant = entries.filter((entry) => !entry.owner || entry.owner === owner)
    const statuses: Report[] = []
    if (relevant.length) {
      const automatic = () => authorized(connection, account)
      if (!active() || !await automatic()) return false
      try {
        const lists = await sources(request, service, account)
        const available = new Set<string>()
        for (const source of lists) {
          if (!active()) return false
          const scope = await scopeOf(source)
          const selected = relevant.filter((entry) => entry.link.scope === scope)
          if (!selected.length) continue
          available.add(scope)
          if (!selected.some((entry) => entry.owner === owner && entry.link.baseline)) {
            statuses.push({ ...report(scope), approvals: selected.length })
            continue
          }
          try {
            const context = { source, planner, request, storage, active, automatic, permissions }
            statuses.push(await syncScope(context, scope))
          } catch (error) {
            statuses.push({ ...report(scope), error: reason(error) })
          }
        }
        for (const { link } of relevant.filter((entry) => entry.owner === owner)) {
          if (available.has(link.scope)) continue
          statuses.push({ ...report(link.scope), error: 'List unavailable. Check access or reconnect the account.' })
          available.add(link.scope)
        }
      } catch (error) {
        statuses.push({ ...report(''), error: reason(error) })
      }
    }
    if (!active()) return false
    if (statuses.some((entry) => entry.error)) ok = false
    publish(device, owner, statuses)
    device.setItem(stamp, String(Date.now()))
  }
  return ok
}

/** The room, Settings, and the tray's short-lived window share one origin. */
export async function runExclusive(deps: Dependencies): Promise<boolean> {
  const locks = globalThis.navigator?.locks
  // In particular, never start a second worker without a cross-window lock.
  if (!locks) return false
  return locks.request('myroom:auto-sync:v1', { ifAvailable: true }, (lock) => lock ? runBackground(deps) : true)
}
