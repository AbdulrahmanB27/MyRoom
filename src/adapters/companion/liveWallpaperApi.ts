export const LIVE_WALLPAPER_ORIGIN = 'http://127.0.0.1:13181'
export const LIVE_WALLPAPER_ENTRY = LIVE_WALLPAPER_ORIGIN + '/index.html'

interface WallpaperPackage {
  version: 1
  id: 'chaos-tracker'
  name: string
  entry: 'index.html'
}

export interface LiveWallpaperState {
  wallpaper: WallpaperPackage | null
  enabled: boolean
  revision: string
}

const endpoint = '/api/live-wallpaper'
const desktopHeader = { 'X-MyRoom-Live-Wallpaper': '1' }

async function parseState(response: Response): Promise<LiveWallpaperState> {
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof result?.error === 'string' ? result.error : 'MyRoom could not change the live wallpaper.'
    throw new Error(message)
  }
  const item = result?.wallpaper
  const validItem = item && item.id === 'chaos-tracker' && item.version === 1 &&
    item.entry === 'index.html' && typeof item.name === 'string'
  if (typeof result?.enabled !== 'boolean' || typeof result.revision !== 'string' ||
      (item !== null && !validItem) || (result.enabled && !validItem)) {
    throw new Error('This version of MyRoom could not read the live wallpaper state.')
  }
  // The frame address is fixed by the desktop app, independently of the response.
  return { wallpaper: item, enabled: result.enabled, revision: result.revision }
}

async function wallpaperRequest(base: string, options: RequestInit): Promise<LiveWallpaperState> {
  return parseState(await fetch(base + endpoint, { cache: 'no-store', ...options }))
}

export async function fetchLiveWallpaper(base: string): Promise<LiveWallpaperState | null> {
  const response = await fetch(base + endpoint, { cache: 'no-store', signal: AbortSignal.timeout(1600) })
  // Older hosts and the Node-only companion do not implement this endpoint.
  if (response.status === 404 || response.status === 405) return null
  return parseState(response)
}

export function installLiveWallpaper(base: string, file: File): Promise<LiveWallpaperState> {
  return wallpaperRequest(base, {
    method: 'POST',
    headers: { ...desktopHeader, 'Content-Type': 'application/zip' },
    body: file,
  })
}

export function selectLiveWallpaper(base: string, enabled: boolean): Promise<LiveWallpaperState> {
  return wallpaperRequest(base, {
    method: 'PUT',
    headers: { ...desktopHeader, 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  })
}
