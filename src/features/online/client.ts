import { getCompanionAuth } from '@/core/storage/companionDetect'

export const providerIds = ['google', 'microsoft', 'todoist', 'twitch', 'youtube', 'roblox', 'play'] as const
export type Provider = (typeof providerIds)[number]
export type LoginMode = 'oauth' | 'token' | 'key'
export interface Connection {
  connected: boolean
  mode: LoginMode
  account: string
}
export interface OnlineStatus {
  installed: boolean
  enabled: boolean
  configured: Provider[]
  providers: Partial<Record<Provider, Connection>>
}

export class OnlineRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

// Credentials only go to the app that served this page. Even an authenticated LAN peer
// must not be able to use this PC's accounts.
export function isDesktopOrigin() {
  if (typeof window === 'undefined' || getCompanionAuth() !== 'local') return false
  return ['http://127.0.0.1:13180', 'http://localhost:13180'].includes(window.location.origin)
}

async function desktop(action: string, input?: unknown) {
  if (!isDesktopOrigin()) throw new OnlineRequestError('Open MyRoom on the Windows PC that holds the account.', 0)
  const response = await fetch('/api/online/' + action, {
    method: input === undefined ? 'GET' : 'POST',
    headers: { 'X-MyRoom-Online': '1', ...(input === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: input === undefined ? undefined : JSON.stringify(input),
    signal: AbortSignal.timeout(action === 'connect' ? 620_000 : action === 'status' ? 6000 : 65_000),
    cache: 'no-store',
    mode: 'same-origin',
    redirect: 'error',
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    throw new OnlineRequestError(typeof result?.error === 'string' ? result.error : 'The desktop app could not complete this request.', response.status)
  }
  return result
}

function status(raw: OnlineStatus): OnlineStatus {
  if (typeof raw.installed !== 'boolean' || typeof raw.enabled !== 'boolean' || !raw.providers) {
    throw new OnlineRequestError('Update MyRoom for Windows to use online services.', 0)
  }
  const providers: OnlineStatus['providers'] = {}
  for (const id of providerIds) {
    const entry = raw.providers[id]
    if (entry?.connected === true) providers[id] = { connected: true, mode: entry.mode, account: entry.account ?? '' }
  }
  const configured = providerIds.filter(id => raw.installed && Array.isArray(raw.configured) && raw.configured.includes(id))
  return { installed: raw.installed, enabled: raw.installed && raw.enabled, configured, providers }
}

export const onlineApi = {
  read: async () => isDesktopOrigin() ? status(await desktop('status')) : null,
  enable: async (enabled: boolean) => status(await desktop('enabled', { enabled })),
  connect: async (provider: Provider) => status(await desktop('connect', { provider, mode: 'oauth' })),
  disconnect: async (provider: Provider) => status(await desktop('disconnect', { provider })),
}

// Native schedules a single-use WebView job when the planner is in the tray.
// Both calls require the same loopback-only desktop transport as account operations.
export const syncJob = {
  claim: async (job: string) => (await desktop('sync/claim', { job })).claimed === true,
  finish: async (job: string, ok: boolean) => { await desktop('sync/complete', { job, ok }) },
}

export function openWebStore() {
  return desktop('store', {})
}

interface OnlineOptions {
  expectedAccount?: string
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
}

/** The native host chooses the origin, verifies the route and supplies account credentials. */
export async function onlineRequest<T>(provider: Provider, path: string, options: OnlineOptions = {}): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('#') || path.includes('\\')) {
    throw new OnlineRequestError('Unsupported provider path.', 400)
  }
  const index = path.indexOf('?')
  const headers = new Headers(options.headers)
  const query = index < 0 ? undefined : Object.fromEntries(new URLSearchParams(path.slice(index + 1)))
  const result = await desktop('request', {
    provider, path: index < 0 ? path : path.slice(0, index), query, method: options.method ?? 'GET',
    expectedAccount: options.expectedAccount, body: options.body, ifMatch: headers.get('If-Match') ?? undefined, requestId: headers.get('X-Request-Id') ?? undefined,
  })
  if (!Number.isInteger(result.status) || result.status < 200 || result.status >= 300) {
    const messages: Record<number, string> = {
      401: 'Reconnect this account in Settings → Online services.',
      403: 'Access denied. Check account permissions and API access.',
      404: 'This item is no longer available.',
      409: 'The item changed. Refresh the preview before syncing.',
      412: 'The item changed. Refresh the preview before syncing.',
      429: 'The provider has reached its request limit. Try again later.',
    }
    throw new OnlineRequestError(messages[result.status] ?? 'Provider request failed (' + result.status + ').', result.status)
  }
  return result.data as T
}
