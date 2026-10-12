import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { hostname, networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createCompanionServer, normalizeFollowUrl } from '../../../companion/server.mjs'
import { createCompanionStorage } from './companionStorage'

// Following (docs/COMPANION.md): a companion relays its data routes to
// another PC's companion, so everything on this PC shows that room.

type Note = { id: string; userId: string; title: string; createdAt: string; updatedAt: string; archived: boolean }
const jsonPost = (url: string, payload: unknown) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })

describe('follow address normalisation', () => {
  it('accepts what a person would type and fills in the port', () => {
    expect(normalizeFollowUrl('192.168.1.20')).toBe('http://192.168.1.20:13180')
    expect(normalizeFollowUrl(' 192.168.1.20:13180 ')).toBe('http://192.168.1.20:13180')
    expect(normalizeFollowUrl('http://study-pc.local:13180/')).toBe('http://study-pc.local:13180')
    expect(normalizeFollowUrl('')).toBeUndefined()
    expect(normalizeFollowUrl('not a url:::')).toBeUndefined()
    expect(normalizeFollowUrl(42)).toBeUndefined()
  })
})

describe('one companion following another', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-follow-'))
  const host = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'host', 'data.json') })
  const follower = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'follower', 'data.json') })
  let hostBase = ''
  let followerBase = ''
  const followerConfig = () => JSON.parse(readFileSync(join(dir, 'follower', 'companion.json'), 'utf8'))

  afterAll(async () => {
    await follower.stop()
    await host.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('starts on its own data', async () => {
    hostBase = `http://127.0.0.1:${(await host.start()).port}`
    followerBase = `http://127.0.0.1:${(await follower.start()).port}`
    expect(await (await fetch(`${followerBase}/api/follow`)).json()).toEqual({ url: null })
    const own = createCompanionStorage(followerBase).store<Note>('test.notes')
    await own.create({ title: 'only on the follower' })
    expect((await own.list()).map((note) => note.title)).toEqual(['only on the follower'])
  })

  it('refuses nonsense, itself, and a PC that is not there', async () => {
    expect((await jsonPost(`${followerBase}/api/follow`, { url: '', password: 'k7mq-x2pd' })).status).toBe(400)
    expect((await jsonPost(`${followerBase}/api/follow`, { url: hostBase, password: 'abc' })).status).toBe(400)
    const itself = await jsonPost(`${followerBase}/api/follow`, { url: followerBase, password: 'k7mq-x2pd' })
    expect(itself.status).toBe(400)
    expect((await itself.json()).error).toMatch(/this PC/)
    const nobody = await jsonPost(`${followerBase}/api/follow`, { url: 'http://127.0.0.1:1', password: 'k7mq-x2pd' })
    expect(nobody.status).toBe(502)
    expect(await (await fetch(`${followerBase}/api/follow`)).json()).toEqual({ url: null })
  }, 15_000)

  it('follows the host once it answers, and persists that', async () => {
    // Same PC, so the host trusts the follower without a password; over the
    // Wi-Fi the password is what gets checked (see the remote suite below).
    const response = await jsonPost(`${followerBase}/api/follow`, { url: hostBase, password: 'k7mq-x2pd' })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ url: hostBase, name: hostname() })
    expect(followerConfig().follow).toEqual({ url: hostBase, password: 'k7mq-x2pd', merged: false })
    expect(await (await fetch(`${followerBase}/api/follow`)).json()).toEqual({ url: hostBase, name: hostname(), reachable: true, merged: false })
  })

  it("relays reads and writes, so the follower shows the host's room", async () => {
    const viaFollower = createCompanionStorage(followerBase).store<Note>('test.notes')
    const onHost = createCompanionStorage(hostBase).store<Note>('test.notes')
    expect(await viaFollower.list()).toEqual([]) // the host's (empty) room, not its own note
    const note = await viaFollower.create({ title: 'written through the follower' })
    expect((await onHost.getById(note.id))?.title).toBe('written through the follower')
    await viaFollower.update(note.id, { title: 'edited through the follower' })
    expect((await onHost.getById(note.id))?.title).toBe('edited through the follower')
    const bundle = await createCompanionStorage(followerBase).exportData(['test.notes'])
    expect((bundle.collections['test.notes'] as Note[]).map((row) => row.title)).toEqual(['edited through the follower'])
    await viaFollower.delete(note.id)
    expect(await onHost.getById(note.id)).toBeUndefined()
  })

  it('keeps ping, sharing and follow itself local while relaying', async () => {
    const ping = await (await fetch(`${followerBase}/api/ping`)).json()
    expect(ping).toMatchObject({ auth: 'local', following: true })
    expect((await (await fetch(`${hostBase}/api/ping`)).json()).following).toBe(false)
    expect((await fetch(`${followerBase}/api/lan`)).status).toBe(200)
    expect((await fetch(`${followerBase}/api/follow`)).status).toBe(200)
  })

  it('relays imports and clears too', async () => {
    const onHost = createCompanionStorage(hostBase)
    await createCompanionStorage(followerBase).importData({
      format: 'myroom-export',
      version: 1,
      exportedAt: new Date().toISOString(),
      collections: { 'test.imported': [{ id: 'imp-1', userId: 'u', title: 'imported', createdAt: 'x', updatedAt: 'x', archived: false } as Note] },
    })
    expect((await onHost.store<Note>('test.imported').getById('imp-1'))?.title).toBe('imported')
    await createCompanionStorage(followerBase).clear()
    expect(await onHost.store<Note>('test.imported').getById('imp-1')).toBeUndefined()
  })

  it('never lets a chain form: following a PC that already follows is refused', async () => {
    // The host would be following its own follower — a loop.
    const response = await jsonPost(`${hostBase}/api/follow`, { url: followerBase, password: 'k7mq-x2pd' })
    expect(response.status).toBe(409)
    expect((await response.json()).error).toMatch(/follows another room/)
    expect(await (await fetch(`${hostBase}/api/follow`)).json()).toEqual({ url: null })
  })

  it('breaks a loop at one hop if one forms anyway', async () => {
    // A request already stamped as relayed must not be relayed again.
    const response = await fetch(`${followerBase}/api/collection/test.notes`, { headers: { 'x-myroom-relay': '1' } })
    expect(response.status).toBe(508)
  })

  it('reports an unreachable host without pretending to be it', async () => {
    const gone = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'gone', 'data.json') })
    const goneBase = `http://127.0.0.1:${(await gone.start()).port}`
    expect((await jsonPost(`${followerBase}/api/follow`, { url: goneBase, password: 'k7mq-x2pd' })).status).toBe(200)
    await gone.stop()
    const response = await fetch(`${followerBase}/api/collection/test.notes`)
    expect(response.status).toBe(502)
    expect((await response.json()).error).toMatch(/couldn't reach/)
  }, 15_000)

  it('stops following and is back on its own data', async () => {
    expect((await jsonPost(`${followerBase}/api/follow`, { url: null })).status).toBe(200)
    expect(followerConfig().follow).toBeUndefined()
    const own = createCompanionStorage(followerBase).store<Note>('test.notes')
    expect((await own.list()).map((note) => note.title)).toEqual(['only on the follower'])
  })
})

const lanAddress = Object.values(networkInterfaces())
  .flat()
  .find((net) => net && net.family === 'IPv4' && !net.internal)?.address

describe.skipIf(!lanAddress)('following over the Wi-Fi checks the password', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-follow-lan-'))
  const host = createCompanionServer({ port: 0, host: '0.0.0.0', lan: true, dataFile: join(dir, 'host', 'data.json') })
  const follower = createCompanionServer({ port: 0, host: '0.0.0.0', dataFile: join(dir, 'follower', 'data.json') })
  let hostBase = ''
  let followerBase = ''
  const hostPassword = () => (JSON.parse(readFileSync(join(dir, 'host', 'companion.json'), 'utf8')) as { password: string }).password

  afterAll(async () => {
    await follower.stop()
    await host.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('rejects the wrong password and accepts the right one', async () => {
    hostBase = `http://${lanAddress}:${(await host.start()).port}`
    followerBase = `http://127.0.0.1:${(await follower.start()).port}`
    const wrong = await jsonPost(`${followerBase}/api/follow`, { url: hostBase, password: 'wrong-key-1' })
    expect(wrong.status).toBe(401)
    expect((await wrong.json()).error).toMatch(/didn't match/)
    expect((await jsonPost(`${followerBase}/api/follow`, { url: hostBase, password: hostPassword() })).status).toBe(200)
    const note = await createCompanionStorage(followerBase).store<Note>('test.lan').create({ title: 'over the wire' })
    expect((await createCompanionStorage(`http://127.0.0.1:${new URL(hostBase).port}`).store<Note>('test.lan').getById(note.id))?.title).toBe('over the wire')
  })

  it('refuses remote callers instead of relaying for them', async () => {
    // A phone paired with the follower must pair with the host instead.
    expect((await jsonPost(`http://127.0.0.1:${new URL(followerBase).port}/api/lan`, { lan: true })).status).toBe(200)
    const followerLan = `http://${lanAddress}:${new URL(followerBase).port}`
    const followerPassword = (JSON.parse(readFileSync(join(dir, 'follower', 'companion.json'), 'utf8')) as { password: string }).password
    const response = await fetch(`${followerLan}/api/collection/test.lan`, { headers: { authorization: `Bearer ${followerPassword}` } })
    expect(response.status).toBe(409)
    // …and is told where the room it shows lives, to open that one instead.
    expect(await response.json()).toMatchObject({ reason: 'follows', follow: hostBase, error: expect.stringMatching(/follows another room/) })
    expect((await fetch(`${followerLan}/api/follow`, { headers: { authorization: `Bearer ${followerPassword}` } })).status).toBe(403)
  })

  it('reports an address that does not resolve instead of storing it', async () => {
    const response = await jsonPost(`${followerBase}/api/follow`, { url: `http://study-pc.example.invalid:${new URL(hostBase).port}`, password: hostPassword() })
    expect(response.status).toBe(502)
    expect((await response.json()).error).toMatch(/couldn't reach/)
    expect(await (await fetch(`${followerBase}/api/follow`)).json()).toMatchObject({ url: hostBase, reachable: true })
  })

  it('turns a password change on the host into a 502, never a 401, for the follower', async () => {
    await jsonPost(`http://127.0.0.1:${new URL(hostBase).port}/api/lan`, { regenerate: true })
    const response = await fetch(`${followerBase}/api/collection/test.lan`)
    expect(response.status).toBe(502)
    expect((await response.json()).error).toMatch(/refused the sync password/)
  })
})

describe("joining with this PC's own records", () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-merge-'))
  const host = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'host', 'data.json') })
  const joiner = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'joiner', 'data.json') })
  let hostBase = ''
  let joinerBase = ''
  type Setting = Omit<Note, 'title'> & { scope: string; values: Record<string, unknown> }

  afterAll(async () => {
    await joiner.stop()
    await host.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('adds what the host lacks, keeps what it has, and never sends settings', async () => {
    hostBase = `http://127.0.0.1:${(await host.start()).port}`
    joinerBase = `http://127.0.0.1:${(await joiner.start()).port}`
    const atHost = createCompanionStorage(hostBase)
    const atJoiner = createCompanionStorage(joinerBase)
    await atHost.store<Note>('test.notes').create({ title: "the host's" }, { id: 'both' })
    await atHost.store<Setting>('core.settings').create({ scope: 'app', values: { theme: 'light' } }, { id: 'app' })
    await atJoiner.store<Note>('test.notes').create({ title: "the joiner's copy" }, { id: 'both' })
    await atJoiner.store<Note>('test.notes').create({ title: 'only on the joiner' }, { id: 'mine' })
    await atJoiner.store<Setting>('core.settings').create({ scope: 'app', values: { theme: 'dark' } }, { id: 'app' })

    const joined = await jsonPost(`${joinerBase}/api/follow`, { url: hostBase, password: 'k7mq-x2pd', merge: true })
    expect(joined.status).toBe(200)
    expect(await joined.json()).toMatchObject({ url: hostBase, merged: 1 })

    const notes = await atHost.store<Note>('test.notes').list()
    expect(Object.fromEntries(notes.map((note) => [note.id, note.title]))).toEqual({ both: "the host's", mine: 'only on the joiner' })
    expect((await atHost.store<Setting>('core.settings').getById('app'))?.values).toEqual({ theme: 'light' })
    // The joiner now shows the host's room.
    expect((await atJoiner.store<Note>('test.notes').list()).map((note) => note.id).sort()).toEqual(['both', 'mine'])
  })

  it('merges only once per follow — a second would bring back what the host deleted', async () => {
    expect(await (await fetch(`${joinerBase}/api/follow`)).json()).toMatchObject({ merged: true })
    const again = await jsonPost(`${joinerBase}/api/follow/merge`, {})
    expect(again.status).toBe(409)
    expect((await again.json()).reason).toBe('already-merged')
  })

  it('joined without merging, adds its own room once on request', async () => {
    await jsonPost(`${joinerBase}/api/follow`, { url: null })
    await createCompanionStorage(joinerBase).store<Note>('test.notes').create({ title: 'added later' }, { id: 'later' })
    expect((await jsonPost(`${joinerBase}/api/follow`, { url: hostBase, password: 'k7mq-x2pd' })).status).toBe(200)
    expect(await (await fetch(`${joinerBase}/api/follow`)).json()).toMatchObject({ merged: false })
    const merged = await jsonPost(`${joinerBase}/api/follow/merge`, {})
    expect(await merged.json()).toEqual({ merged: 1 })
    expect((await createCompanionStorage(hostBase).store<Note>('test.notes').getById('later'))?.title).toBe('added later')
    expect((await jsonPost(`${joinerBase}/api/follow/merge`, {})).status).toBe(409)
  })

  it('says so when there is nothing to merge into', async () => {
    await jsonPost(`${joinerBase}/api/follow`, { url: null })
    const alone = await jsonPost(`${joinerBase}/api/follow/merge`, {})
    expect(alone.status).toBe(409)
    expect((await alone.json()).reason).toBe('not-following')
  })
})
