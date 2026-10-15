import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer as createHttpServer } from 'node:http'
import { createServer as createTcpServer, type Server, type Socket } from 'node:net'
import { hostname, networkInterfaces, tmpdir, type NetworkInterfaceInfo } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createCompanionServer, ownAddresses, sweepCandidates, tailscalePeerAddresses } from '../../../companion/server.mjs'

// Finding the other PC (docs/COMPANION.md): a companion names itself and
// its own addresses, sweeps its network for other PCs that are sharing,
// and says why joining one failed. The Rust server in desktop/src-tauri
// mirrors exactly this.

const jsonPost = (url: string, payload: unknown) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
const getJson = async (url: string, init?: RequestInit) => (await fetch(url, init)).json()
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Listen on a free loopback port; resolves to its base URL. */
const listen = (server: Server) =>
  new Promise<string>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server.address() as { port: number }).port}`)),
  )
const close = (server: Server) => new Promise<void>((resolve) => server.close(() => resolve()))

describe("this PC's own addresses", () => {
  const nic = (address: string, prefix: number, extra: Partial<NetworkInterfaceInfo> = {}) =>
    ({ address, netmask: '', family: 'IPv4', mac: '00:00:00:00:00:00', internal: false, cidr: `${address}/${prefix}`, ...extra }) as NetworkInterfaceInfo
  const v6 = { address: 'fd7a::1', netmask: '', family: 'IPv6', mac: '', internal: false, cidr: 'fd7a::1/128', scopeid: 0 } as NetworkInterfaceInfo

  it('lists real IPv4 networks with the home Wi-Fi first and virtual switches last, ties in interface order', () => {
    const interfaces = {
      Tailscale: [v6, nic('100.65.169.29', 32)],
      'vEthernet (WSL)': [nic('172.20.160.1', 20)],
      Ethernet: [nic('10.0.0.5', 8)],
      'Wi-Fi': [nic('192.168.1.204', 24)],
      'Wi-Fi 2': [nic('192.168.50.7', 24)],
      'Ethernet 2': [nic('169.254.10.20', 16)],
      'Loopback Pseudo-Interface 1': [nic('127.0.0.1', 8, { internal: true })],
    }
    expect(ownAddresses(interfaces)).toEqual([
      { address: '192.168.1.204', network: 'Wi-Fi', prefix: 24 },
      { address: '192.168.50.7', network: 'Wi-Fi 2', prefix: 24 },
      { address: '10.0.0.5', network: 'Ethernet', prefix: 8 },
      { address: '100.65.169.29', network: 'Tailscale', prefix: 32 },
      // WSL's switch is inside this PC: its address must never pass for this PC's own.
      { address: '172.20.160.1', network: 'vEthernet (WSL)', prefix: 20 },
    ])
  })

  it('puts a campus network before Tailscale, and Tailscale last', () => {
    const interfaces = {
      Tailscale: [nic('100.65.169.29', 32)],
      'Wi-Fi': [nic('66.71.118.210', 17)],
    }
    expect(ownAddresses(interfaces).map(({ network }) => network)).toEqual(['Wi-Fi', 'Tailscale'])
  })

  it('never sweeps a network with public addresses — that would be a port scan of strangers', () => {
    expect(sweepCandidates([{ address: '66.71.118.210', prefix: 17 }])).toEqual([])
    expect(sweepCandidates([{ address: '100.65.169.29', prefix: 10 }])).toEqual([])
  })

  it('never sweeps a virtual switch inside this PC', () => {
    expect(sweepCandidates([{ address: '172.20.160.1', prefix: 20, network: 'vEthernet (WSL)' }])).toEqual([])
    expect(sweepCandidates([{ address: '192.168.56.1', prefix: 24, network: 'VirtualBox Host-Only Network' }])).toEqual([])
  })

  it("reads the IPv4 address of this user's own online Tailscale devices, and nobody else's", () => {
    const me = 7455699747547798
    const status = {
      Self: { HostName: 'AbdulrahmansLAP', TailscaleIPs: ['100.65.169.29', 'fd7a::1'], Online: true, UserID: me },
      Peer: {
        a: { HostName: 'AbdulrahmansPC', TailscaleIPs: ['100.119.49.28', 'fd7a:115c:a1e0::7d3b:311d'], Online: true, UserID: me },
        b: { HostName: 'Z Fold6', TailscaleIPs: ['100.112.72.112'], Online: false, UserID: me },
        c: { HostName: 'v6 only', TailscaleIPs: ['fd7a::9'], Online: true, UserID: me },
        d: { HostName: 'no addresses', Online: true, UserID: me },
        e: { HostName: 'a colleague', TailscaleIPs: ['100.70.1.2'], Online: true, UserID: 1234 },
        f: { HostName: "a friend's shared node", TailscaleIPs: ['100.70.1.3'], Online: true, UserID: me, ShareeNode: true },
      },
    }
    expect(tailscalePeerAddresses(status)).toEqual(['100.119.49.28'])
    expect(tailscalePeerAddresses({ Peer: status.Peer })).toEqual([])
    expect(tailscalePeerAddresses({})).toEqual([])
    expect(tailscalePeerAddresses(null)).toEqual([])
  })

  it('reads the prefix from the netmask when there is no cidr', () => {
    expect(ownAddresses({ 'Wi-Fi': [nic('192.168.1.204', 0, { cidr: null, netmask: '255.255.255.0' })] })).toEqual([
      { address: '192.168.1.204', network: 'Wi-Fi', prefix: 24 },
    ])
  })

  it('sweeps every other host of a /24', () => {
    const candidates = sweepCandidates([{ address: '192.168.1.204', prefix: 24 }])
    expect(candidates).toHaveLength(253)
    expect(candidates).toContain('192.168.1.1')
    expect(candidates).toContain('192.168.1.254')
    for (const skipped of ['192.168.1.0', '192.168.1.255', '192.168.1.204']) expect(candidates).not.toContain(skipped)
  })

  it('narrows a big subnet to the /24 around this PC', () => {
    const candidates = sweepCandidates([{ address: '172.20.160.1', prefix: 20 }])
    expect(candidates).toHaveLength(253)
    expect(candidates.every((ip) => ip.startsWith('172.20.160.'))).toBe(true)
  })

  it('handles tiny subnets and skips point-to-point, self-assigned and own addresses', () => {
    expect(sweepCandidates([{ address: '10.1.1.1', prefix: 30 }])).toEqual(['10.1.1.2'])
    expect(sweepCandidates([{ address: '100.65.169.29', prefix: 32 }])).toEqual([])
    expect(sweepCandidates([{ address: '10.1.1.0', prefix: 31 }])).toEqual([])
    expect(sweepCandidates([{ address: '169.254.10.20', prefix: 16 }])).toEqual([])
    // Two addresses on one network: swept once, neither of them probed.
    const twice = sweepCandidates([
      { address: '192.168.1.204', prefix: 24 },
      { address: '192.168.1.50', prefix: 24 },
    ])
    expect(twice).toHaveLength(252)
    expect(twice).not.toContain('192.168.1.50')
  })
})

describe('a companion introduces itself', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-discover-self-'))
  // `host` pins the bind address so toggling `lan` never rebinds mid-test.
  const companion = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'data.json') })
  let base = ''
  let port = 0

  afterAll(async () => {
    await companion.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it("puts this PC's name on ping", async () => {
    port = (await companion.start()).port
    base = `http://127.0.0.1:${port}`
    expect(await getJson(`${base}/api/ping`)).toMatchObject({ app: 'myroom-companion', name: hostname() })
  })

  it('shows its own addresses, name and port even while not sharing', async () => {
    const state = await getJson(`${base}/api/lan`)
    expect(state).toMatchObject({ lan: false, urls: [], name: hostname(), port, firewall: false })
    expect(state).not.toHaveProperty('restart')
    expect(state.addresses).toEqual(ownAddresses().map(({ address, network }) => ({ address, network })))
    for (const entry of state.addresses as { address: string; network: string }[]) {
      expect(Object.keys(entry).sort()).toEqual(['address', 'network'])
      expect(entry.address).not.toMatch(/^(127\.|169\.254\.)/)
      expect(entry.network).not.toBe('')
    }
  })

  it('offers a URL per address, in the same order, once sharing is on', async () => {
    const state = await (await jsonPost(`${base}/api/lan`, { lan: true })).json()
    expect(state).toMatchObject({ lan: true, name: hostname(), port, firewall: false })
    expect(state.urls).toEqual((state.addresses as { address: string }[]).map(({ address }) => `http://${address}:${port}`))
  })
})

describe('finding the other PCs on the network', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-discover-'))
  const bases: Record<'self' | 'other' | 'third' | 'plain' | 'legacy' | 'hostOnly' | 'silent' | 'closed', string> = {
    self: '', other: '', third: '', plain: '', legacy: '', hostOnly: '', silent: '', closed: '',
  }
  const companion = (name: string, candidates?: () => string[]) =>
    createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, name, 'data.json'), discoverCandidates: candidates })
  const self = companion('self', () => Object.values(bases))
  const other = companion('other')
  const third = companion('third')
  // Something else entirely on an HTTP port, an older companion that sends
  // no name, one that only answers to its IP, and a port that accepts but
  // never answers.
  const reply = (status: number, body: unknown) =>
    createHttpServer((_req, res) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    })
  const plain = reply(200, { ok: true })
  const legacy = reply(200, { ok: true, app: 'myroom-companion', version: 1, auth: 'local', following: false })
  const hostOnly = reply(403, { error: 'unexpected host' })
  const hung = new Set<Socket>()
  const silent = createTcpServer((socket) => hung.add(socket))

  afterAll(async () => {
    for (const socket of hung) socket.destroy()
    await Promise.all([self.stop(), other.stop(), third.stop(), close(plain), close(legacy), close(hostOnly), close(silent)])
    rmSync(dir, { recursive: true, force: true })
  })

  it('sweeps the candidates, keeps only companions, and is quick about it', async () => {
    bases.self = `http://127.0.0.1:${(await self.start()).port}`
    bases.other = `http://127.0.0.1:${(await other.start()).port}`
    bases.third = `http://127.0.0.1:${(await third.start()).port}`
    bases.plain = await listen(plain)
    bases.legacy = await listen(legacy)
    bases.hostOnly = await listen(hostOnly)
    bases.silent = await listen(silent)
    const gone = createTcpServer()
    bases.closed = await listen(gone)
    await close(gone)

    const started = Date.now()
    const { found } = await getJson(`${bases.self}/api/discover`)
    expect(Date.now() - started).toBeLessThan(2000) // the silent port costs its 700 ms, no more
    // Itself left out, an unnamed companion listed by its IP, sorted by name then url.
    const expected = [
      { url: bases.legacy, name: '127.0.0.1', following: false },
      { url: bases.other, name: hostname(), following: false },
      { url: bases.third, name: hostname(), following: false },
    ]
    expect(found).toEqual(expected.sort((a, b) => byText(a.name, b.name) || byText(a.url, b.url)))
  })

  it('says which PC already shows another room', async () => {
    expect((await jsonPost(`${bases.other}/api/follow`, { url: bases.third, password: 'k7mq-x2pd' })).status).toBe(200)
    const { found } = await getJson(`${bases.self}/api/discover`)
    expect(found.find((room: { url: string }) => room.url === bases.other)).toEqual({ url: bases.other, name: hostname(), following: true })
    expect(found.find((room: { url: string }) => room.url === bases.third).following).toBe(false)
  })

  it('reports the followed PC as reachable, by name', async () => {
    expect(await getJson(`${bases.other}/api/follow`)).toEqual({ url: bases.third, name: hostname(), reachable: true, merged: false, pending: 0, copy: expect.any(Boolean) })
    expect(await getJson(`${bases.self}/api/follow`)).toEqual({ url: null })
  })

  it('names every reason joining can fail', async () => {
    const refusal = async (url: string, password = 'k7mq-x2pd') => {
      const response = await jsonPost(`${bases.self}/api/follow`, { url, password })
      const body = await response.json()
      expect(body.error).toEqual(expect.any(String))
      return [response.status, body.reason]
    }
    expect(await refusal('')).toEqual([400, 'bad-address'])
    expect(await refusal(bases.other, 'abc')).toEqual([400, 'bad-password'])
    expect(await refusal(bases.self)).toEqual([400, 'self'])
    expect(await refusal(bases.closed)).toEqual([502, 'unreachable'])
    expect(await refusal(bases.plain)).toEqual([502, 'not-myroom'])
    expect(await refusal(bases.hostOnly)).toEqual([502, 'host-name'])
    expect(await refusal(bases.other)).toEqual([409, 'is-follower'])
    expect(await getJson(`${bases.self}/api/follow`)).toEqual({ url: null })
  }, 20_000)

  it('joins by name and says so', async () => {
    const response = await jsonPost(`${bases.self}/api/follow`, { url: bases.third, password: 'k7mq-x2pd' })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ url: bases.third, name: hostname() })
  })

  it('reports the followed PC as unreachable once it is gone, without a name', async () => {
    await third.stop()
    expect(await getJson(`${bases.self}/api/follow`)).toEqual({ url: bases.third, reachable: false, problem: 'unreachable', merged: false, pending: 0, copy: expect.any(Boolean) })
  }, 10_000)
})

const lanAddress = Object.values(networkInterfaces())
  .flat()
  .find((net) => net && net.family === 'IPv4' && !net.internal)?.address

describe.skipIf(!lanAddress)('joining a PC over the Wi-Fi', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-discover-lan-'))
  const host = createCompanionServer({ port: 0, host: '0.0.0.0', lan: true, dataFile: join(dir, 'host', 'data.json') })
  const follower = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'follower', 'data.json') })
  let hostLan = ''
  let hostLocal = ''
  let followerBase = ''
  const hostPassword = () => (JSON.parse(readFileSync(join(dir, 'host', 'companion.json'), 'utf8')) as { password: string }).password
  const follow = (password: string) => jsonPost(`${followerBase}/api/follow`, { url: hostLan, password })

  afterAll(async () => {
    await follower.stop()
    await host.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('refuses the wrong password as such', async () => {
    const { port } = await host.start()
    hostLan = `http://${lanAddress}:${port}`
    hostLocal = `http://127.0.0.1:${port}`
    followerBase = `http://127.0.0.1:${(await follower.start()).port}`
    const response = await follow('wrong-key-1')
    expect(response.status).toBe(401)
    expect((await response.json()).reason).toBe('wrong-password')
  })

  it('answers a sweep without the password in time, however often it comes', async () => {
    // A sweep never sends the password, so it must never count as a guess.
    for (let i = 0; i < 8; i++) {
      const started = Date.now()
      expect(await getJson(`${hostLan}/api/ping`)).toMatchObject({ auth: 'required', name: hostname() })
      expect(Date.now() - started).toBeLessThan(500)
    }
  })

  it('never sweeps for a device on the network', async () => {
    const response = await fetch(`${hostLan}/api/discover`, { headers: { authorization: `Bearer ${hostPassword()}` } })
    expect(response.status).toBe(403)
    expect((await response.json()).error).toEqual(expect.any(String))
  })

  it('follows with the right password, and says so when the code changes', async () => {
    const response = await follow(hostPassword())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ url: hostLan, name: hostname() })
    expect(await getJson(`${followerBase}/api/follow`)).toEqual({ url: hostLan, name: hostname(), reachable: true, merged: false, pending: 0, copy: expect.any(Boolean) })
    await jsonPost(`${hostLocal}/api/lan`, { regenerate: true })
    // It still answers — with its name — but the stored code is no longer it.
    expect(await getJson(`${followerBase}/api/follow`)).toEqual({
      url: hostLan,
      name: hostname(),
      reachable: false,
      problem: 'wrong-password',
      merged: false,
      pending: 0,
      copy: expect.any(Boolean),
    })
  })

  it('says when sharing is switched off on that PC', async () => {
    await jsonPost(`${hostLocal}/api/lan`, { lan: false })
    const response = await follow(hostPassword())
    expect(response.status).toBe(409)
    expect((await response.json()).reason).toBe('sharing-off')
  })
})

describe('a device that answers the sweep with a redirect', () => {
  // Something on the network bounces every ping back to this PC's own
  // /api/discover. Followed, that request arrives from loopback — trusted —
  // and starts another sweep, which pings it again, forever.
  const dir = mkdtempSync(join(tmpdir(), 'myroom-discover-redirect-'))
  let hits = 0
  let target = ''
  const bouncer = createHttpServer((_req, res) => {
    hits++
    res.writeHead(302, { location: `${target}/api/discover` })
    res.end()
  })
  let bouncerBase = ''
  const self = createCompanionServer({
    port: 0,
    host: '127.0.0.1',
    dataFile: join(dir, 'data.json'),
    discoverCandidates: () => [bouncerBase],
  })

  afterAll(async () => {
    await Promise.all([self.stop(), close(bouncer)])
    rmSync(dir, { recursive: true, force: true })
  })

  it('is asked once and never followed', async () => {
    target = `http://127.0.0.1:${(await self.start()).port}`
    await new Promise<void>((resolve) => bouncer.listen(0, '127.0.0.1', () => resolve()))
    bouncerBase = `http://127.0.0.1:${(bouncer.address() as { port: number }).port}`
    expect(await getJson(`${target}/api/discover`)).toEqual({ found: [] })
    await new Promise((settle) => setTimeout(settle, 1500))
    expect(hits).toBe(1)
  })
})
