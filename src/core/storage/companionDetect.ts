/**
 * Boot-time companion discovery. The companion (docs/COMPANION.md) is a
 * local file-backed server; when it's running, every surface prefers it
 * over IndexedDB so browser, extension, and wallpaper share one dataset.
 * Production builds only — dev keeps its own IndexedDB sandbox.
 */

const COMPANION_PORT = 13180
const PROBE_TIMEOUT_MS = 400

let companionUrl: string | undefined

/** Set when detectCompanion found a live companion; '' = same origin. */
export function getCompanionUrl(): string | undefined {
  return companionUrl
}

async function ping(base: string): Promise<boolean> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
  try {
    const response = await fetch(`${base}/api/ping`, { signal: controller.signal })
    if (!response.ok) return false
    const body = (await response.json()) as { app?: string }
    return body.app === 'myroom-companion'
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

export async function detectCompanion(): Promise<void> {
  if (!import.meta.env.PROD) return
  const candidates: string[] = []
  if (/^https?:$/.test(window.location.protocol)) candidates.push('') // served by the companion itself?
  candidates.push(`http://127.0.0.1:${COMPANION_PORT}`)
  for (const base of candidates) {
    if (await ping(base)) {
      companionUrl = base
      console.info(`MyRoom: connected to companion${base ? ` at ${base}` : ' (same origin)'} — data lives on disk.`)
      return
    }
  }
}
