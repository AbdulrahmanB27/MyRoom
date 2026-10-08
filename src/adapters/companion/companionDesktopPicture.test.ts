import { mkdtempSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createCompanionServer, sniffImageType } from '../../../companion/server.mjs'
import { desktopPictureUrl, getDesktopPicture } from './companionApi'

// The desktop picture (docs/COMPANION.md → "The desktop picture"): clear
// mode borrows this PC's own wallpaper from the companion. Read-only, this
// PC only, never relayed. The Rust server in desktop/src-tauri mirrors it.

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60, 7)])
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(90, 3)])
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4, 1), Buffer.from('WEBPVP8 '), Buffer.alloc(30, 2)])
const BMP = Buffer.concat([Buffer.from('BM'), Buffer.alloc(40, 5)])

const versionOf = (file: string) => {
  const stats = statSync(file)
  return `${Math.trunc(stats.mtimeMs)}-${stats.size}`
}

describe('sniffImageType', () => {
  it('names the formats a browser can draw from their first bytes', () => {
    expect(sniffImageType(JPEG)).toBe('image/jpeg')
    expect(sniffImageType(PNG)).toBe('image/png')
    expect(sniffImageType(WEBP)).toBe('image/webp')
    expect(sniffImageType(BMP)).toBe('image/bmp')
    expect(sniffImageType(Buffer.from('RIFF....WAVEfmt '))).toBeUndefined()
    expect(sniffImageType(Buffer.from([0x49, 0x49, 0xbc, 0x01]))).toBeUndefined() // JPEG XR: browsers can't
    expect(sniffImageType(Buffer.alloc(0))).toBeUndefined()
    expect(sniffImageType(undefined)).toBeUndefined()
  })

  it('reads a plain Uint8Array as well as a Buffer', () => {
    // A copy that is no Buffer: no Buffer#toString to lean on.
    const webp = new Uint8Array(WEBP)
    expect(Buffer.isBuffer(webp)).toBe(false)
    expect(sniffImageType(webp)).toBe('image/webp')
    expect(sniffImageType(new Uint8Array(JPEG))).toBe('image/jpeg')
    expect(sniffImageType(new TextEncoder().encode('RIFF....WAVEfmt '))).toBeUndefined()
  })
})

describe('the desktop picture on this PC', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-desktop-picture-'))
  const picture = join(dir, 'TranscodedWallpaper')
  writeFileSync(picture, JPEG)
  const companion = createCompanionServer({
    port: 0,
    host: '127.0.0.1',
    dataFile: join(dir, 'data.json'),
    desktopPictureFile: picture,
  })
  let base = ''

  afterAll(async () => {
    await companion.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('says a picture is there, its version and its type', async () => {
    base = `http://127.0.0.1:${(await companion.start()).port}`
    const response = await fetch(`${base}/api/desktop-picture`)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({ available: true, version: versionOf(picture), type: 'image/jpeg' })
    // The app's client reads the same answer.
    expect(await getDesktopPicture(base)).toEqual({ available: true, version: versionOf(picture), type: 'image/jpeg' })
  })

  it('serves the bytes with the sniffed type and an entity tag', async () => {
    const response = await fetch(`${base}/api/desktop-picture/image`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/jpeg')
    expect(response.headers.get('etag')).toBe(`"${versionOf(picture)}"`)
    expect(response.headers.get('cache-control')).toBe('no-cache')
    expect(Buffer.from(await response.arrayBuffer()).equals(JPEG)).toBe(true)
  })

  it('lets a URL naming the current version be kept for good, and answers a known tag with 304', async () => {
    const version = versionOf(picture)
    const pinned = await fetch(`${base}${desktopPictureUrl('', version)}`)
    expect(pinned.status).toBe(200)
    expect(pinned.headers.get('cache-control')).toBe('private, max-age=31536000, immutable')
    const stale = await fetch(`${base}/api/desktop-picture/image?v=1-2`)
    expect(stale.headers.get('cache-control')).toBe('no-cache')
    const again = await fetch(`${base}/api/desktop-picture/image`, { headers: { 'if-none-match': `W/"${version}"` } })
    expect(again.status).toBe(304)
    expect(again.headers.get('etag')).toBe(`"${version}"`)
  })

  it('answers HEAD with the headers alone', async () => {
    const response = await fetch(`${base}/api/desktop-picture/image`, { method: 'HEAD' })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/jpeg')
    expect(response.headers.get('content-length')).toBe(String(JPEG.length))
    expect((await response.arrayBuffer()).byteLength).toBe(0)
  })

  it('moves the version when Windows rewrites the picture', async () => {
    const before = versionOf(picture)
    writeFileSync(picture, PNG)
    utimesSync(picture, new Date(), new Date(Date.now() + 5000))
    const info = await (await fetch(`${base}/api/desktop-picture`)).json()
    expect(info).toEqual({ available: true, version: versionOf(picture), type: 'image/png' })
    expect(info.version).not.toBe(before)
    const response = await fetch(`${base}/api/desktop-picture/image`, { headers: { 'if-none-match': `"${before}"` } })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
  })

  it('says there is none when the file is empty, unreadable as a picture, or gone', async () => {
    writeFileSync(picture, Buffer.alloc(0))
    expect(await (await fetch(`${base}/api/desktop-picture`)).json()).toEqual({ available: false })
    writeFileSync(picture, Buffer.from([0x49, 0x49, 0xbc, 0x01, 0, 0, 0, 0]))
    expect(await (await fetch(`${base}/api/desktop-picture`)).json()).toEqual({ available: false })
    rmSync(picture)
    expect(await (await fetch(`${base}/api/desktop-picture`)).json()).toEqual({ available: false })
    const image = await fetch(`${base}/api/desktop-picture/image`)
    expect(image.status).toBe(404)
    expect((await image.json()).error).toBe('no desktop picture')
    writeFileSync(picture, WEBP)
    expect((await (await fetch(`${base}/api/desktop-picture`)).json()).type).toBe('image/webp')
  })

  it('refuses browser pages from other origins, and a rebound host name', async () => {
    const foreign = { headers: { origin: 'https://evil.example.com' } }
    expect((await fetch(`${base}/api/desktop-picture`, foreign)).status).toBe(403)
    expect((await fetch(`${base}/api/desktop-picture/image`, foreign)).status).toBe(403)
    // Its own pages, the file:// wallpaper and the extension may.
    expect((await fetch(`${base}/api/desktop-picture`, { headers: { origin: base } })).status).toBe(200)
    expect((await fetch(`${base}/api/desktop-picture`, { headers: { origin: 'null' } })).status).toBe(200)
    expect((await fetch(`${base}/api/desktop-picture`, { headers: { origin: 'chrome-extension://abc' } })).status).toBe(200)
    const status = await new Promise<number>((resolve, reject) => {
      const { port } = new URL(base)
      request(
        { host: '127.0.0.1', port, path: '/api/desktop-picture/image', headers: { host: 'evil.example.com:13180' } },
        (res) => {
          res.resume()
          resolve(res.statusCode ?? 0)
        },
      )
        .on('error', reject)
        .end()
    })
    expect(status).toBe(403)
  })

  it('has nothing to write: other methods are not routes', async () => {
    expect((await fetch(`${base}/api/desktop-picture`, { method: 'POST', body: '{}' })).status).toBe(404)
    expect((await fetch(`${base}/api/desktop-picture/image`, { method: 'PUT', body: 'x' })).status).toBe(404)
    expect((await fetch(`${base}/api/desktop-picture/image`, { method: 'DELETE' })).status).toBe(404)
  })
})

describe('a companion from before the route', () => {
  it('is told apart from a desktop with no picture, and from a companion that fails', async () => {
    // What an older companion (Node or desktop app) answers any route it doesn't know.
    let status = 404
    const older = createServer((_req, res) => {
      res.writeHead(status, { 'content-type': 'application/json', connection: 'close' })
      res.end(JSON.stringify({ error: status === 404 ? 'unknown api route' : 'broken' }))
    })
    await new Promise<void>((resolve) => older.listen(0, '127.0.0.1', resolve))
    try {
      const address = older.address()
      const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
      expect(await getDesktopPicture(base)).toEqual({ available: false, outdated: true })
      // Any other failure is no answer at all — the backdrop says the companion isn't answering.
      status = 500
      await expect(getDesktopPicture(base)).rejects.toThrow('HTTP 500')
    } finally {
      await new Promise((resolve) => older.close(resolve))
    }
  })
})

describe('a PC that follows another room', () => {
  it('still shows its own desktop picture — the route is never relayed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'myroom-desktop-picture-follow-'))
    const picture = join(dir, 'TranscodedWallpaper')
    writeFileSync(picture, JPEG)
    // Following a PC that is not there: every relayed route fails with 502.
    writeFileSync(join(dir, 'companion.json'), JSON.stringify({ follow: { url: 'http://127.0.0.1:1', password: 'k7mq-x2pd' } }))
    const follower = createCompanionServer({
      port: 0,
      host: '127.0.0.1',
      dataFile: join(dir, 'data.json'),
      desktopPictureFile: picture,
    })
    try {
      const base = `http://127.0.0.1:${(await follower.start()).port}`
      expect((await fetch(`${base}/api/data`)).status).toBe(502)
      expect(await (await fetch(`${base}/api/desktop-picture`)).json()).toMatchObject({ available: true, type: 'image/jpeg' })
      expect((await fetch(`${base}/api/desktop-picture/image`)).status).toBe(200)
    } finally {
      await follower.stop()
      rmSync(dir, { recursive: true, force: true })
    }
  }, 15_000)
})

// A non-loopback peer needs this machine's own LAN address (see the auth
// suite); skipped on a machine without one.
const lanAddress = Object.values(networkInterfaces())
  .flat()
  .find((net) => net && net.family === 'IPv4' && !net.internal)?.address

describe.skipIf(!lanAddress)('another device on the Wi-Fi', () => {
  it('is refused the picture even with the right sync password', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'myroom-desktop-picture-remote-'))
    const picture = join(dir, 'TranscodedWallpaper')
    writeFileSync(picture, JPEG)
    writeFileSync(join(dir, 'companion.json'), JSON.stringify({ lan: true, password: 'k7mq-x2pd' }))
    const companion = createCompanionServer({
      port: 0,
      host: '0.0.0.0',
      dataFile: join(dir, 'data.json'),
      desktopPictureFile: picture,
    })
    try {
      const { port } = await companion.start()
      const remote = `http://${lanAddress}:${port}`
      const key = { headers: { authorization: 'Bearer k7mq-x2pd' } }
      // The password works for the room's data…
      expect((await fetch(`${remote}/api/data`, key)).status).toBe(200)
      // …but the desktop picture never leaves this PC.
      const info = await fetch(`${remote}/api/desktop-picture`, key)
      expect(info.status).toBe(403)
      expect((await info.json()).error).toBe('the desktop picture stays on its own PC')
      expect((await fetch(`${remote}/api/desktop-picture/image`, key)).status).toBe(403)
      expect((await fetch(`${remote}/api/desktop-picture/image`)).status).toBe(403)
      // The same server still answers this PC.
      expect((await fetch(`http://127.0.0.1:${port}/api/desktop-picture`)).status).toBe(200)
    } finally {
      await companion.stop()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
