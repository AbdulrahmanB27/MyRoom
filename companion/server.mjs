// MyRoom companion: a zero-dependency local server that gives every
// surface (browser, extension, wallpaper) one file-backed dataset.
// It is deliberately a dumb record store — all entity logic (ids,
// timestamps, queries) lives in the shared client-side entityOps, so
// adapters can never drift. See docs/COMPANION.md.
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const DEFAULT_PORT = 13180

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

const COLLECTION_NAME = /^[\w.-]+$/

export function createCompanionServer({ port = DEFAULT_PORT, host, dataFile, staticDir, lan } = {}) {
  // ---- LAN sharing -------------------------------------------------------
  // Off = localhost only (nothing on the network can see the server).
  // On = bound to 0.0.0.0 so devices on the same Wi-Fi share this data.
  // Persisted in companion.json next to the data file; the settings UI
  // toggles it live via /api/lan. An explicit `host` option (tests)
  // pins the bind address and disables the whole mechanism.
  const configFile = join(dirname(dataFile), 'companion.json')
  function readConfig() {
    try {
      return JSON.parse(readFileSync(configFile, 'utf8'))
    } catch {
      return {}
    }
  }
  let lanEnabled = lan ?? readConfig().lan === true
  const bindHost = () => host ?? (lanEnabled ? '0.0.0.0' : '127.0.0.1')
  function saveConfig() {
    mkdirSync(dirname(configFile), { recursive: true })
    writeFileSync(configFile, JSON.stringify({ ...readConfig(), lan: lanEnabled }))
  }
  function lanUrls() {
    if (!lanEnabled) return []
    const activePort = server.address()?.port ?? port
    return Object.values(networkInterfaces())
      .flat()
      .filter((net) => net && net.family === 'IPv4' && !net.internal)
      .map((net) => `http://${net.address}:${activePort}`)
  }

  // ---- file-backed store -------------------------------------------------
  /** @type {{ collections: Record<string, Record<string, object>> }} */
  let data = { collections: {} }
  if (existsSync(dataFile)) {
    try {
      data = JSON.parse(readFileSync(dataFile, 'utf8'))
      if (!data || typeof data.collections !== 'object') data = { collections: {} }
    } catch {
      // Corrupt file: keep it untouched on disk, start empty in memory.
      console.error(`[companion] could not parse ${dataFile} — starting empty (file left as-is)`)
      data = { collections: {} }
    }
  }
  let saveTimer = null
  function flush() {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = null
    mkdirSync(dirname(dataFile), { recursive: true })
    const tmp = `${dataFile}.tmp`
    writeFileSync(tmp, JSON.stringify(data))
    renameSync(tmp, dataFile)
  }
  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(flush, 300)
  }
  const table = (name) => (data.collections[name] ??= {})

  // ---- http --------------------------------------------------------------
  function json(res, status, body) {
    // Live data: no browser or service worker may ever serve it stale.
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    })
    res.end(body === undefined ? '' : JSON.stringify(body))
  }
  function readBody(req) {
    return new Promise((resolvePromise, reject) => {
      const chunks = []
      req.on('data', (chunk) => chunks.push(chunk))
      req.on('end', () => {
        try {
          resolvePromise(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined)
        } catch (error) {
          reject(error)
        }
      })
      req.on('error', reject)
    })
  }

  async function handleApi(req, res, pathname) {
    const parts = pathname.split('/').filter(Boolean) // ['api', ...]
    if (pathname === '/api/ping' && req.method === 'GET') {
      return json(res, 200, { ok: true, app: 'myroom-companion', version: 1 })
    }
    if (pathname === '/api/lan' && req.method === 'GET') {
      return json(res, 200, { lan: lanEnabled, urls: lanUrls() })
    }
    if (pathname === '/api/lan' && req.method === 'POST') {
      const body = await readBody(req)
      const next = body?.lan === true
      if (next !== lanEnabled) {
        lanEnabled = next
        saveConfig()
        // Respond first, then rebind on the new address.
        setTimeout(() => {
          server.close(() => server.listen(port, bindHost()))
          server.closeAllConnections?.()
        }, 120)
      }
      return json(res, 200, { lan: lanEnabled, urls: lanUrls() })
    }
    if (pathname === '/api/data' && req.method === 'GET') {
      const collections = Object.fromEntries(
        Object.entries(data.collections).map(([name, rows]) => [name, Object.values(rows)]),
      )
      return json(res, 200, { collections })
    }
    if (pathname === '/api/import' && req.method === 'POST') {
      const body = await readBody(req)
      const mode = body?.mode === 'replace' ? 'replace' : 'merge'
      for (const [name, entities] of Object.entries(body?.collections ?? {})) {
        if (!COLLECTION_NAME.test(name) || !Array.isArray(entities)) continue
        if (mode === 'replace') data.collections[name] = {}
        for (const entity of entities) {
          if (entity && typeof entity.id === 'string') table(name)[entity.id] = entity
        }
      }
      scheduleSave()
      return json(res, 200, { ok: true })
    }
    if (pathname === '/api/clear' && req.method === 'POST') {
      data = { collections: {} }
      scheduleSave()
      return json(res, 200, { ok: true })
    }
    if (parts[1] === 'collection' && parts[2] && COLLECTION_NAME.test(parts[2])) {
      const name = parts[2]
      const id = parts[3] && decodeURIComponent(parts[3])
      if (!id && req.method === 'GET') return json(res, 200, Object.values(table(name)))
      if (id && req.method === 'GET') {
        const entity = table(name)[id]
        return entity ? json(res, 200, entity) : json(res, 404, { error: 'not found' })
      }
      if (id && req.method === 'PUT') {
        const entity = await readBody(req)
        if (!entity || entity.id !== id) return json(res, 400, { error: 'entity id mismatch' })
        table(name)[id] = entity
        scheduleSave()
        return json(res, 200, entity)
      }
      if (id && req.method === 'DELETE') {
        delete table(name)[id]
        scheduleSave()
        return json(res, 204)
      }
    }
    return json(res, 404, { error: 'unknown api route' })
  }

  function handleStatic(req, res, pathname) {
    if (!staticDir || req.method !== 'GET') return json(res, 404, { error: 'not found' })
    const requested = pathname === '/' ? '/index.html' : decodeURIComponent(pathname)
    const filePath = resolve(staticDir, `.${normalize(requested)}`)
    if (!filePath.startsWith(resolve(staticDir)) || !existsSync(filePath)) {
      // Hash routing: any unknown path boots the app shell.
      const index = resolve(staticDir, 'index.html')
      if (existsSync(index)) {
        res.writeHead(200, { 'content-type': MIME['.html'] })
        return res.end(readFileSync(index))
      }
      return json(res, 404, { error: 'not found' })
    }
    res.writeHead(200, { 'content-type': MIME[extname(filePath)] ?? 'application/octet-stream' })
    res.end(readFileSync(filePath))
  }

  const server = createServer((req, res) => {
    // Local-only server; open CORS lets the extension and file:// wallpaper in.
    res.setHeader('access-control-allow-origin', '*')
    res.setHeader('access-control-allow-methods', 'GET,PUT,POST,DELETE,OPTIONS')
    res.setHeader('access-control-allow-headers', 'content-type')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      return res.end()
    }
    const pathname = new URL(req.url, 'http://localhost').pathname
    const handle = pathname.startsWith('/api/') ? handleApi : handleStatic
    Promise.resolve(handle(req, res, pathname)).catch((error) => {
      json(res, 500, { error: String(error?.message ?? error) })
    })
  })

  return {
    server,
    flush,
    start: () =>
      new Promise((resolvePromise, reject) => {
        server.once('error', reject)
        server.listen(port, bindHost(), () => resolvePromise({ port: server.address().port }))
      }),
    stop: () =>
      new Promise((resolvePromise) => {
        flush()
        server.close(() => resolvePromise())
      }),
  }
}

// ---- CLI -------------------------------------------------------------------
const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const arg = (flag) => {
    const index = process.argv.indexOf(flag)
    return index !== -1 ? process.argv[index + 1] : undefined
  }
  const appData = process.env.APPDATA ?? join(process.env.HOME ?? '.', '.config')
  // LAN sharing normally lives in companion.json (toggled from the app's
  // settings). --lan forces it on for this run — trusted networks only.
  const companion = createCompanionServer({
    port: Number(arg('--port') ?? process.env.COMPANION_PORT ?? DEFAULT_PORT),
    lan: process.argv.includes('--lan') ? true : undefined,
    dataFile: arg('--data') ?? join(appData, 'MyRoom', 'data.json'),
    staticDir: arg('--dir') ?? resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist'),
  })
  companion
    .start()
    .then(({ port }) => console.log(`MyRoom companion running at http://localhost:${port} (Ctrl+C to stop)`))
    .catch((error) => {
      console.error(`[companion] failed to start: ${error.message}`)
      process.exit(1)
    })
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      companion.flush()
      process.exit(0)
    })
  }
}
