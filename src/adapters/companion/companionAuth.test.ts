import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  createCompanionServer,
  generatePassword,
  isAllowedOrigin,
  isLoopbackAddress,
  isTrustedHost,
  normalizePassword,
} from '../../../companion/server.mjs'
import { createCompanionStorage } from './companionStorage'

// The sync password contract (docs/COMPANION.md): callers on this PC
// (loopback) are trusted as-is; every other device must present the
// password. The Rust server in desktop/src-tauri mirrors exactly this.

const CODE = /^[abcdefghjkmnpqrstuvwxyz23456789]{4}-[abcdefghjkmnpqrstuvwxyz23456789]{4}$/
const jsonPost = (url: string, payload: unknown, headers: Record<string, string> = {}) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(payload) })

describe('sync password helpers', () => {
  it('trusts every loopback spelling and nothing else', () => {
    expect(isLoopbackAddress('127.0.0.1')).toBe(true)
    expect(isLoopbackAddress('127.9.9.9')).toBe(true)
    expect(isLoopbackAddress('::1')).toBe(true)
    expect(isLoopbackAddress('::ffff:127.0.0.1')).toBe(true)
    expect(isLoopbackAddress('192.168.1.5')).toBe(false)
    expect(isLoopbackAddress('::ffff:192.168.1.5')).toBe(false)
    expect(isLoopbackAddress('10.0.0.1')).toBe(false)
    expect(isLoopbackAddress(undefined)).toBe(false)
  })

  it('generates readable, unambiguous pairing codes that pass its own rule', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 50; i++) {
      const code = generatePassword()
      expect(code).toMatch(CODE)
      expect(normalizePassword(code)).toBe(code)
      seen.add(code)
    }
    expect(seen.size).toBeGreaterThan(45)
  })

  it('normalizes passwords: trimmed, 8–64 printable ASCII characters', () => {
    expect(normalizePassword('  k7mq-x2pd ')).toBe('k7mq-x2pd')
    expect(normalizePassword('my room key')).toBe('my room key')
    expect(normalizePassword('abcdefg')).toBeUndefined() // 7
    expect(normalizePassword('a'.repeat(65))).toBeUndefined()
    // Browsers refuse non-ASCII header values, so such a password could never be sent.
    expect(normalizePassword('пароль-2024')).toBeUndefined()
    expect(normalizePassword('room🔑key-1')).toBeUndefined()
    expect(normalizePassword('tab\there-1')).toBeUndefined()
    expect(normalizePassword(42)).toBeUndefined()
    expect(normalizePassword(undefined)).toBeUndefined()
  })

  it('answers only to hosts an attacker cannot rebind', () => {
    expect(isTrustedHost('localhost:13180')).toBe(true)
    expect(isTrustedHost('127.0.0.1:13180')).toBe(true)
    expect(isTrustedHost('192.168.1.204:13180')).toBe(true)
    expect(isTrustedHost('[::1]:13180')).toBe(true)
    expect(isTrustedHost('study-pc.local:13180')).toBe(true)
    expect(isTrustedHost('STUDY-PC:13180')).toBe(true)
    expect(isTrustedHost('evil.example.com:13180')).toBe(false)
    expect(isTrustedHost(undefined)).toBe(false)
  })

  it("lets in only the companion's own pages, the file:// wallpaper and extensions", () => {
    const host = 'localhost:13180'
    expect(isAllowedOrigin(undefined, host)).toBe(true) // curl, MCP server
    expect(isAllowedOrigin('null', host)).toBe(true) // file://
    expect(isAllowedOrigin('chrome-extension://abcdef', host)).toBe(true)
    expect(isAllowedOrigin('moz-extension://abcdef', host)).toBe(true)
    expect(isAllowedOrigin('http://localhost:13180', host)).toBe(true)
    expect(isAllowedOrigin('http://192.168.1.204:13180', '192.168.1.204:13180')).toBe(true)
    expect(isAllowedOrigin('https://evil.example.com', host)).toBe(false)
    expect(isAllowedOrigin('http://localhost:5173', host)).toBe(false)
    expect(isAllowedOrigin('garbage', host)).toBe(false)
  })
})

describe('sharing controls from this PC', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-companion-auth-'))
  const dataFile = join(dir, 'data.json')
  const configFile = join(dir, 'companion.json')
  // `host` pins the bind address so toggling `lan` never rebinds mid-test.
  const companion = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile })
  let base = ''
  const config = () => JSON.parse(readFileSync(configFile, 'utf8')) as { lan?: boolean; password?: string }

  afterAll(async () => {
    await companion.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('reports local auth and no password while sharing is off', async () => {
    const { port } = await companion.start()
    base = `http://127.0.0.1:${port}`
    const ping = await (await fetch(`${base}/api/ping`)).json()
    expect(ping).toMatchObject({ app: 'myroom-companion', auth: 'local' })
    const lan = await (await fetch(`${base}/api/lan`)).json()
    expect(lan).toMatchObject({ lan: false })
    expect(lan.password).toBeUndefined()
  })

  it('generates a password the moment sharing turns on, and persists both', async () => {
    const body = await (await jsonPost(`${base}/api/lan`, { lan: true })).json()
    expect(body.lan).toBe(true)
    expect(body.password).toMatch(CODE)
    expect(config()).toEqual({ lan: true, password: body.password })
  })

  it('accepts a custom password, rejects unusable ones, and can regenerate', async () => {
    const custom = await jsonPost(`${base}/api/lan`, { password: ' my room key ' })
    expect(custom.status).toBe(200)
    expect((await custom.json()).password).toBe('my room key')
    expect(config().password).toBe('my room key')

    for (const bad of ['abcdefg', 'пароль-2024', null, 7]) {
      const response = await jsonPost(`${base}/api/lan`, { password: bad })
      expect(response.status).toBe(400)
      expect((await response.json()).error).toMatch(/8-64 plain characters/)
    }
    expect(config().password).toBe('my room key')

    const regenerated = await (await jsonPost(`${base}/api/lan`, { regenerate: true })).json()
    expect(regenerated.password).not.toBe('my room key')
    expect(regenerated.password).toMatch(CODE)
    expect(config().password).toBe(regenerated.password)
  })

  it('keeps the password when sharing is switched off, so devices stay paired', async () => {
    const before = config().password
    const body = await (await jsonPost(`${base}/api/lan`, { lan: false })).json()
    expect(body).toMatchObject({ lan: false, password: before })
    expect(config()).toEqual({ lan: false, password: before })
  })

  it('answers a malformed body with 400, not 500', async () => {
    const response = await fetch(`${base}/api/lan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"lan":',
    })
    expect(response.status).toBe(400)
    expect(config().lan).toBe(false)
  })

  it('refuses browser pages from other origins even on this PC', async () => {
    const foreign = { origin: 'https://evil.example.com' }
    expect((await fetch(`${base}/api/data`, { headers: foreign })).status).toBe(403)
    expect((await fetch(`${base}/api/lan`, { headers: foreign })).status).toBe(403)
    expect((await jsonPost(`${base}/api/lan`, { lan: true }, foreign)).status).toBe(403)
    expect(config().lan).toBe(false)
    // Its own pages, the wallpaper and extensions are fine.
    expect((await fetch(`${base}/api/data`, { headers: { origin: base } })).status).toBe(200)
    expect((await fetch(`${base}/api/data`, { headers: { origin: 'null' } })).status).toBe(200)
    expect((await fetch(`${base}/api/data`, { headers: { origin: 'chrome-extension://abc' } })).status).toBe(200)
  })

  it('refuses a Host header that could be a rebound DNS name', async () => {
    // fetch() won't forge Host, so go one level down.
    const status = await new Promise<number>((resolve, reject) => {
      const { port } = new URL(base)
      request({ host: '127.0.0.1', port, path: '/api/data', headers: { host: 'evil.example.com:13180' } }, (res) => {
        res.resume()
        resolve(res.statusCode ?? 0)
      })
        .on('error', reject)
        .end()
    })
    expect(status).toBe(403)
  })
})

describe('--lan for one run', () => {
  it('forces sharing on without changing the saved preference', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'myroom-companion-flag-'))
    const dataFile = join(dir, 'data.json')
    const forced = createCompanionServer({ port: 0, host: '127.0.0.1', lan: true, dataFile })
    try {
      const { port } = await forced.start()
      const state = await (await fetch(`http://127.0.0.1:${port}/api/lan`)).json()
      expect(state.lan).toBe(true)
      expect(state.password).toMatch(CODE)
      // The password was generated and saved; the preference stayed off.
      expect(JSON.parse(readFileSync(join(dir, 'companion.json'), 'utf8'))).toEqual({ lan: false, password: state.password })
    } finally {
      await forced.stop()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('sets an unreadable config aside instead of overwriting it on the next save', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'myroom-companion-unreadable-'))
    const dataFile = join(dir, 'data.json')
    const broken = '{"lan":true,"password":"k7mq-x2pd",}'
    writeFileSync(join(dir, 'companion.json'), broken)
    const companion = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile })
    try {
      const { port } = await companion.start()
      await jsonPost(`http://127.0.0.1:${port}/api/lan`, { lan: true })
      expect(readFileSync(join(dir, 'companion.json.unreadable'), 'utf8')).toBe(broken)
      expect(JSON.parse(readFileSync(join(dir, 'companion.json'), 'utf8')).lan).toBe(true)
    } finally {
      await companion.stop()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('keeps a hand-edited config that starts with a byte-order mark', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'myroom-companion-bom-'))
    const dataFile = join(dir, 'data.json')
    // Notepad and PowerShell write one; the password behind it must survive.
    writeFileSync(join(dir, 'companion.json'), '\uFEFF{"lan":true,"password":"k7mq-x2pd","autostartConfigured":true}')
    const companion = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile })
    try {
      const { port } = await companion.start()
      const state = await (await fetch(`http://127.0.0.1:${port}/api/lan`)).json()
      expect(state).toMatchObject({ lan: true, password: 'k7mq-x2pd' })
      await jsonPost(`http://127.0.0.1:${port}/api/lan`, { lan: false })
      expect(JSON.parse(readFileSync(join(dir, 'companion.json'), 'utf8'))).toMatchObject({ lan: false, password: 'k7mq-x2pd', autostartConfigured: true })
    } finally {
      await companion.stop()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

// Remote-caller behaviour needs a non-loopback peer address, so the
// server binds to this machine's own LAN address and the test connects
// through it. Vitest reports these as skipped on a machine without one
// (offline laptop, CI box) — the local suite above cannot observe the
// gate because loopback callers are exempt by design.
const lanAddress = Object.values(networkInterfaces())
  .flat()
  .find((net) => net && net.family === 'IPv4' && !net.internal)?.address

describe.skipIf(!lanAddress)('remote devices on the Wi-Fi', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-companion-remote-'))
  const dataFile = join(dir, 'data.json')
  const staticDir = join(dir, 'dist')
  // Bound to every interface: the LAN address plays the phone, 127.0.0.1 plays the host PC.
  const companion = createCompanionServer({ port: 0, host: '0.0.0.0', lan: true, dataFile, staticDir })
  let base = ''
  let local = ''
  const password = () => (JSON.parse(readFileSync(join(dir, 'companion.json'), 'utf8')) as { password: string }).password
  const withKey = (key: string) => ({ headers: { authorization: `Bearer ${key}` } })

  afterAll(async () => {
    await companion.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('starts sharing with a generated password already in place', async () => {
    mkdirSync(staticDir, { recursive: true })
    writeFileSync(join(staticDir, 'index.html'), '<!doctype html><title>MyRoom</title>')
    const { port } = await companion.start()
    base = `http://${lanAddress}:${port}`
    local = `http://127.0.0.1:${port}`
    expect(password()).toMatch(CODE)
  })

  it('answers ping openly but says the password is owed', async () => {
    expect(await (await fetch(`${base}/api/ping`)).json()).toMatchObject({ app: 'myroom-companion', auth: 'required' })
    expect(await (await fetch(`${base}/api/ping`, withKey('wrong-key-1'))).json()).toMatchObject({ auth: 'required' })
    expect(await (await fetch(`${base}/api/ping`, withKey(password()))).json()).toMatchObject({ auth: 'ok' })
  })

  it('refuses data without the password (missing or wrong) with 401', async () => {
    expect((await fetch(`${base}/api/collection/ideas`)).status).toBe(401)
    expect((await fetch(`${base}/api/data`, withKey('wrong-key-1'))).status).toBe(401)
    expect((await fetch(`${base}/api/collection/ideas/x`, { method: 'PUT', body: '{"id":"x"}' })).status).toBe(401)
    expect((await fetch(`${base}/api/clear`, { method: 'POST' })).status).toBe(401)
  })

  it('never lets a remote device see or change sharing settings', async () => {
    expect((await fetch(`${base}/api/lan`, withKey(password()))).status).toBe(403)
    const change = await jsonPost(`${base}/api/lan`, { lan: false, password: 'hijacked-key' }, withKey(password()).headers)
    expect(change.status).toBe(403)
    expect(password()).not.toBe('hijacked-key')
  })

  it('serves the app shell without the password so a device can reach the prompt', async () => {
    for (const path of ['/', '/some/hash-route']) {
      const response = await fetch(`${base}${path}`)
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toMatch(/text\/html/)
      expect(await response.text()).toContain('MyRoom')
    }
  })

  it('works end to end through the adapter once the key is given', async () => {
    const storage = createCompanionStorage(base, { key: password() })
    const notes = storage.store<{ id: string; userId: string; title: string; createdAt: string; updatedAt: string; archived: boolean }>(
      'test.remote',
    )
    const note = await notes.create({ title: 'from the phone' })
    expect((await notes.getById(note.id))?.title).toBe('from the phone')
    expect((await (await fetch(`${base}/api/collection/test.remote`)).json()).error).toBe('sync password required')
  })

  it('tells the adapter when its key stops working', async () => {
    let unauthorized = 0
    const storage = createCompanionStorage(base, { key: 'stale-key-1', onUnauthorized: () => unauthorized++ })
    await expect(storage.store('test.remote').list()).rejects.toThrow(/401/)
    expect(unauthorized).toBe(1)
  })

  it('shuts paired devices out the moment sharing is switched off', async () => {
    expect((await jsonPost(`${local}/api/lan`, { lan: false })).status).toBe(200)
    expect(await (await fetch(`${base}/api/ping`, withKey(password()))).json()).toMatchObject({ auth: 'off' })
    const refused = await fetch(`${base}/api/data`, withKey(password()))
    expect(refused.status).toBe(401)
    expect((await refused.json()).error).toBe('sharing is switched off')
    expect((await jsonPost(`${local}/api/lan`, { lan: true })).status).toBe(200)
    expect(await (await fetch(`${base}/api/ping`, withKey(password()))).json()).toMatchObject({ auth: 'ok' })
  })

  it('slows a guesser down after a handful of wrong passwords', async () => {
    // The wrong guesses above already used some of the free ones; burn the rest.
    for (let i = 0; i < 5; i++) await fetch(`${base}/api/ping`, withKey(`guess-${i}-xx`))
    const started = Date.now()
    await fetch(`${base}/api/ping`, withKey('one-more-guess'))
    expect(Date.now() - started).toBeGreaterThanOrEqual(900)
    // A right answer clears the slate for that device.
    expect(await (await fetch(`${base}/api/ping`, withKey(password()))).json()).toMatchObject({ auth: 'ok' })
    const quick = Date.now()
    await fetch(`${base}/api/ping`, withKey('wrong-again-1'))
    expect(Date.now() - quick).toBeLessThan(500)
  })
}, 20_000)
