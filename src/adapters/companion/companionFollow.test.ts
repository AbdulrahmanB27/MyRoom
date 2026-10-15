import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import { hostname, networkInterfaces, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createCompanionServer, normalizeFollowUrl, planFor, queueChange } from '../../../companion/server.mjs'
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
    expect(await (await fetch(`${followerBase}/api/follow`)).json()).toEqual({ url: hostBase, name: hostname(), reachable: true, merged: false, pending: 0, copy: expect.any(Boolean) })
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

  it('reports a room it never reached without pretending to be it', async () => {
    // Following a PC that has been away since: no copy of its room to carry on with.
    const lonely = join(dir, 'lonely')
    mkdirSync(lonely, { recursive: true })
    writeFileSync(join(lonely, 'companion.json'), JSON.stringify({ follow: { url: 'http://127.0.0.1:1', password: 'k7mq-x2pd' } }))
    const stranded = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(lonely, 'data.json') })
    const strandedBase = `http://127.0.0.1:${(await stranded.start()).port}`
    const response = await fetch(`${strandedBase}/api/collection/test.notes`)
    expect(response.status).toBe(502)
    expect((await response.json()).error).toMatch(/couldn't reach/)
    await stranded.stop()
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

  it('carries on from its copy when the host changes its password — never a 401 — and says why', async () => {
    expect((await fetch(`${followerBase}/api/data`)).status).toBe(200) // the copy is whole
    await jsonPost(`http://127.0.0.1:${new URL(hostBase).port}/api/lan`, { regenerate: true })
    const response = await fetch(`${followerBase}/api/collection/test.lan`)
    expect(response.status).toBe(200)
    expect(((await response.json()) as Note[]).map((note) => note.title)).toEqual(['over the wire'])
    expect(await (await fetch(`${followerBase}/api/follow`)).json()).toMatchObject({ reachable: false, problem: 'wrong-password' })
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

describe('a follower whose room is away', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-away-'))
  const hostData = join(dir, 'host', 'data.json')
  let host = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: hostData })
  const follower = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'follower', 'data.json') })
  let hostPort = 0
  let followerBase = ''
  const notesVia = (base: string) => createCompanionStorage(base).store<Note>('test.notes')
  const follow = async () => (await fetch(`${followerBase}/api/follow`)).json() as Promise<{ reachable: boolean; pending: number }>

  afterAll(async () => {
    await follower.stop()
    await host.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('carries on from its copy while the room is away', async () => {
    hostPort = (await host.start()).port
    followerBase = `http://127.0.0.1:${(await follower.start()).port}`
    expect((await jsonPost(`${followerBase}/api/follow`, { url: `http://127.0.0.1:${hostPort}`, password: 'k7mq-x2pd' })).status).toBe(200)
    await notesVia(followerBase).create({ title: 'kept' }, { id: 'kept' })
    await notesVia(followerBase).create({ title: 'to edit' }, { id: 'edited' })
    await notesVia(followerBase).create({ title: 'to delete' }, { id: 'deleted' })
    expect((await fetch(`${followerBase}/api/data`)).status).toBe(200)
    await host.stop()

    const away = notesVia(followerBase)
    expect((await away.list()).map((note) => note.title).sort()).toEqual(['kept', 'to delete', 'to edit'])
    await away.create({ title: 'made while away' }, { id: 'made' })
    await away.update('edited', { title: 'edited while away' })
    await away.delete('deleted')
    await away.create({ title: 'here and gone' }, { id: 'brief' })
    await away.delete('brief')
    expect((await away.list()).map((note) => note.title).sort()).toEqual(['edited while away', 'kept', 'made while away'])
    expect(await follow()).toMatchObject({ reachable: false, pending: 3 })
    // Wholesale changes wait for the room itself.
    expect((await jsonPost(`${followerBase}/api/import`, { collections: {} })).status).toBe(503)
    follower.flushCopy()
    expect(JSON.parse(readFileSync(join(dir, 'follower', 'followed.json'), 'utf8')).queue).toHaveLength(3)
  }, 30_000)

  it('sends what changed while away as soon as the room is back, then follows it again', async () => {
    host = createCompanionServer({ port: hostPort, host: '127.0.0.1', dataFile: hostData })
    await host.start()
    // Meanwhile on the host: an edit of its own, newer than anything here.
    const onHost = notesVia(`http://127.0.0.1:${hostPort}`)
    await onHost.update('kept', { title: 'kept, edited on the host' })
    const deadline = Date.now() + 15_000
    while ((await follow()).pending > 0 && Date.now() < deadline) await new Promise((done) => setTimeout(done, 200))
    expect(await follow()).toMatchObject({ reachable: true, pending: 0 })
    expect((await onHost.list()).map((note) => note.title).sort()).toEqual(['edited while away', 'kept, edited on the host', 'made while away'])
    // Relayed again: the follower shows the host's room, the host's own edit included.
    expect((await notesVia(followerBase).list()).map((note) => note.title).sort()).toEqual(['edited while away', 'kept, edited on the host', 'made while away'])
  }, 30_000)
})

describe('catching up after being away', () => {
  type Rec = { id: string; updatedAt: string; [field: string]: unknown }
  type Change = { seq: number; collection: string; id: string; entity: Rec | null; was: Rec | null; sent: Rec | null }
  const rec = (id: string, updatedAt: string, fields: Record<string, unknown> = {}): Rec => ({ id, updatedAt, ...fields })
  const change = (seq: number, id: string, entity: Rec | null, was: Rec | null, sent: Rec | null = null): Change => ({
    seq,
    collection: 'test.notes',
    id,
    entity,
    was,
    sent,
  })
  const was = rec('a', 't1', { title: 'Plan', done: false, priority: 3 })

  it('sends only what changed here, and keeps what the room changed meanwhile', () => {
    // Here: renamed. There: completed. Both stay.
    const ours = rec('a', 't3', { title: 'Plan the trip', done: false, priority: 3 })
    const theirs = rec('a', 't2', { title: 'Plan', done: true, priority: 3 })
    expect(planFor(change(1, 'a', ours, was), theirs)).toEqual({ put: rec('a', 't3', { title: 'Plan the trip', done: true, priority: 3 }) })
    // Untouched there: goes over as it is.
    expect(planFor(change(1, 'a', ours, was), was)).toEqual({ put: ours })
    // Nothing new to say: nothing sent.
    expect(planFor(change(1, 'a', theirs, was), theirs)).toBe('skip')
  })

  it('gives a field both sides changed to the newer change, and merges objects key by key', () => {
    const before = rec('s', 't1', { values: { theme: 'light', clock: true } })
    const ours = rec('s', 't3', { values: { theme: 'dark', clock: true } })
    const theirs = rec('s', 't2', { values: { theme: 'light', clock: false } })
    expect(planFor(change(1, 's', ours, before), theirs)).toEqual({ put: rec('s', 't3', { values: { theme: 'dark', clock: false } }) })
    const older = rec('a', 't2', { title: 'mine, older', done: false, priority: 3 })
    const newer = rec('a', 't3', { title: 'theirs, newer', done: false, priority: 3 })
    expect(planFor(change(1, 'a', older, was), newer)).toBe('skip')
  })

  it('lets a delete win over an edit, on either side', () => {
    expect(planFor(change(1, 'a', null, was), rec('a', 't2', { title: 'edited there' }))).toBe('delete')
    expect(planFor(change(1, 'a', rec('a', 't3', { title: 'edited here' }), was), null)).toBe('skip')
    expect(planFor(change(1, 'a', null, was), null)).toBe('skip')
  })

  it("never lets a record made here empty the room's own of the same id: values fill in where one side has none", () => {
    // A default made just by opening a view, and the room's real one.
    const madeHere = rec('weekday', 't9', { dayType: 'weekday', slots: [], note: 'from here' })
    const theirs = rec('weekday', 't2', { dayType: 'weekday', slots: ['sleep', 'work'] })
    expect(planFor(change(1, 'weekday', madeHere, null), theirs)).toEqual({
      put: rec('weekday', 't9', { dayType: 'weekday', slots: ['sleep', 'work'], note: 'from here' }),
    })
    expect(planFor(change(1, 'weekday', rec('weekday', 't9', { slots: [] }), null), rec('weekday', 't9', { slots: ['x'] }))).toBe('skip')
    // Made here and not there: created. Made and deleted here, never there: nothing.
    expect(planFor(change(1, 'new', rec('new', 't1'), null), null)).toEqual({ put: rec('new', 't1') })
    expect(planFor(change(1, 'new', null, null), rec('new', 't5'))).toBe('skip')
  })

  it('treats a record whose sending may have landed as the room\'s: a later delete reaches it', () => {
    const sent = rec('x', 't1', { title: 'made here', createdAt: 'c1' })
    expect(planFor(change(1, 'x', null, null, sent), sent)).toBe('delete')
    expect(planFor(change(1, 'x', rec('x', 't2', { title: 'renamed here', createdAt: 'c1' }), null, sent), sent)).toEqual({
      put: rec('x', 't2', { title: 'renamed here', createdAt: 'c1' }),
    })
    // Landed, then completed there: still the same record (its createdAt), so the delete reaches it.
    expect(planFor(change(1, 'x', null, null, sent), rec('x', 't3', { title: 'made here', createdAt: 'c1', done: true }))).toBe('delete')
  })

  it('takes what it sent, where the room still holds it, for where a field stood — so an undo goes over', () => {
    // Completed here; the PUT landed but its answer was lost; then un-completed here.
    const before = rec('y', 't1', { status: 'active' })
    const sent = rec('y', 't2', { status: 'completed', completedAt: 'T' })
    const undone = rec('y', 't3', { status: 'active' })
    expect(planFor(change(1, 'y', undone, before, sent), sent)).toEqual({ put: rec('y', 't3', { status: 'active' }) })
    // Landed, then renamed there; then un-completed here: both stay.
    const renamed = rec('y', 't2b', { status: 'completed', completedAt: 'T', title: 'renamed there' })
    expect(planFor(change(1, 'y', undone, before, sent), renamed)).toEqual({ put: rec('y', 't3', { status: 'active', title: 'renamed there' }) })
    // A field the send cleared, then put back here: back it goes.
    const inProject = rec('p', 't1', { title: 'T', projectId: 'p1' })
    const outOfIt = rec('p', 't2', { title: 'T' })
    expect(planFor(change(1, 'p', rec('p', 't3', { title: 'T', projectId: 'p1' }), inProject, outOfIt), outOfIt)).toEqual({
      put: rec('p', 't3', { title: 'T', projectId: 'p1' }),
    })
    // Inside an object: switched here (landed, unanswered), a sibling changed there, switched back here.
    const roomBefore = rec('room', 't1', { values: { background: 'room', showHints: true } })
    const clear = rec('room', 't2', { values: { background: 'clear', showHints: true } })
    const hintsOff = rec('room', 't2b', { values: { background: 'clear', showHints: false } })
    const back = rec('room', 't3', { values: { background: 'room', showHints: true } })
    expect(planFor(change(1, 'room', back, roomBefore, clear), hintsOff)).toEqual({
      put: rec('room', 't3', { values: { background: 'room', showHints: false } }),
    })
  })

  it('keeps fields that belong together on one side when both changed the same field', () => {
    // There: completed (status + completedAt). Here, later: moved to Later.
    const task = rec('t', 't1', { status: 'active', orderIndex: 1 })
    const completed = rec('t', 't2', { status: 'completed', completedAt: 'T', orderIndex: 1 })
    const later = rec('t', 't3', { status: 'planned', orderIndex: 4 })
    expect(planFor(change(1, 't', later, task), completed)).toEqual({ put: rec('t', 't3', { status: 'planned', orderIndex: 4 }) })
    // An event moved there, its end moved here later: never a last day before the first.
    const event = rec('e', 't1', { date: '2026-10-20', endDate: '2026-10-22' })
    const moved = rec('e', 't2', { date: '2026-10-27', endDate: '2026-10-29' })
    const longer = rec('e', 't3', { date: '2026-10-20', endDate: '2026-10-24' })
    expect(planFor(change(1, 'e', longer, event), moved)).toEqual({ put: longer })
    // The start moved there, the end moved here: the dates move as one, from the newer.
    const oneDay = rec('e', 't1', { date: '2026-10-10' })
    const rescheduled = rec('e', 't2', { date: '2026-10-15' })
    const threeDays = rec('e', 't3', { date: '2026-10-10', endDate: '2026-10-12' })
    expect(planFor(change(1, 'e', threeDays, oneDay), rescheduled)).toEqual({ put: threeDays })
    // A wallpaper uploaded on each side: picture, shape and kind from one of them.
    const room = rec('room', 't1', { values: { wallpaperId: 'custom', customWallpaper: 'A', customAspect: 1.78, customKind: 'image', showHints: true } })
    const video = rec('room', 't2', { values: { wallpaperId: 'custom', customWallpaper: 'B', customAspect: 2.33, customKind: 'video', showHints: true } })
    const image = rec('room', 't3', { values: { wallpaperId: 'custom', customWallpaper: 'C', customAspect: 1.33, customKind: 'image', showHints: false } })
    expect(planFor(change(1, 'room', video, room), image)).toBe('skip')
    expect(planFor(change(1, 'room', image, room), video)).toEqual({ put: image })
    // Different fields changed: both stay (a drag here, a completion there).
    const dragged = rec('t', 't3', { status: 'active', orderIndex: 4 })
    expect(planFor(change(1, 't', dragged, task), completed)).toEqual({
      put: rec('t', 't3', { status: 'completed', completedAt: 'T', orderIndex: 4 }),
    })
  })

  it('keeps a day\'s note written on one PC when the other, later, only coloured the day', () => {
    const there = rec('2026-10-15', 't2', { date: '2026-10-15', dayColor: 'red', note: 'long day' })
    const here = rec('2026-10-15', 't3', { date: '2026-10-15', dayColor: 'green' })
    expect(planFor(change(1, '2026-10-15', here, null), there)).toEqual({
      put: rec('2026-10-15', 't3', { date: '2026-10-15', dayColor: 'green', note: 'long day' }),
    })
  })

  it('merges lists of records by id: added on either side stays, removed on either side goes', () => {
    const spot = (id: string, x: number) => ({ id, x })
    const before = rec('room', 't1', { hotspots: [spot('a', 1), spot('b', 1), spot('c', 1)] })
    const ours = rec('room', 't2', { hotspots: [spot('b', 1), spot('c', 2), spot('d', 1)] })
    const theirs = rec('room', 't3', { hotspots: [spot('a', 1), spot('b', 5), spot('e', 1)] })
    expect(planFor(change(1, 'room', ours, before), theirs)).toEqual({
      put: rec('room', 't3', { hotspots: [spot('b', 5), spot('e', 1), spot('d', 1)] }),
    })
  })

  it('gives a day both PCs wrote while apart to the later writing', () => {
    const there = rec('2026-10-15', 't1', { date: '2026-10-15', note: 'gym' })
    const here = rec('2026-10-15', 't2', { date: '2026-10-15', note: 'evening: read', dayColor: 'blue' })
    expect(planFor(change(1, '2026-10-15', here, null), there)).toEqual({ put: here })
    // A value the other side never set fills in either way.
    const colourOnly = rec('2026-10-15', 't2', { date: '2026-10-15', dayColor: 'blue' })
    expect(planFor(change(1, '2026-10-15', colourOnly, null), there)).toEqual({
      put: rec('2026-10-15', 't2', { date: '2026-10-15', note: 'gym', dayColor: 'blue' }),
    })
  })

  it('merges lists inside: tags as sets, a day of hours hour by hour', () => {
    const tagged = rec('a', 't1', { tags: ['a', 'b'] })
    expect(planFor(change(1, 'a', rec('a', 't3', { tags: ['a', 'b', 'c'] }), tagged), rec('a', 't2', { tags: ['b', 'd'] }))).toEqual({
      put: rec('a', 't3', { tags: ['b', 'd', 'c'] }),
    })
    const day = rec('d', 't1', { slots: [null, null, null, null] })
    expect(planFor(change(1, 'd', rec('d', 't3', { slots: [null, null, 's', 's'] }), day), rec('d', 't2', { slots: ['w', 'w', null, null] }))).toEqual({
      put: rec('d', 't3', { slots: ['w', 'w', 's', 's'] }),
    })
  })

  it('queues one change per record, and forgets a record made and deleted while away', () => {
    const queue: Change[] = []
    queueChange(queue, change(1, 'a', rec('a', 't2'), was), undefined)
    queueChange(queue, change(2, 'a', rec('a', 't3'), rec('a', 't2')), undefined)
    expect(queue).toEqual([change(1, 'a', rec('a', 't3'), was)])
    queueChange(queue, change(3, 'new', rec('new', 't3'), null), undefined)
    queueChange(queue, change(4, 'new', null, rec('new', 't3')), undefined)
    expect(queue.map((queued) => queued.id)).toEqual(['a'])
    queueChange(queue, change(5, 'never-there', null, null), undefined)
    expect(queue.map((queued) => queued.id)).toEqual(['a'])
  })

  it('keeps a record that may have landed when it is deleted, and changes the latest entry of a record', () => {
    const maybeSent: Change[] = [change(1, 'x', rec('x', 't1'), null, rec('x', 't1'))]
    queueChange(maybeSent, change(2, 'x', null, rec('x', 't1')), undefined)
    expect(maybeSent).toEqual([change(1, 'x', null, null, rec('x', 't1'))])
    // On its way (seq 1): a change behind it, and later changes go to that one.
    const queue: Change[] = [change(1, 'x', rec('x', 't1'), null)]
    queueChange(queue, change(2, 'x', rec('x', 't2'), rec('x', 't1')), 1)
    queueChange(queue, change(3, 'x', null, rec('x', 't2')), undefined)
    expect(queue).toEqual([change(1, 'x', rec('x', 't1'), null), change(2, 'x', null, rec('x', 't1'))])
  })
})

describe('a queue kept through going home, a restart, and a new address', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-kept-'))
  const hostData = join(dir, 'host', 'data.json')
  const followerData = join(dir, 'follower', 'data.json')
  let host = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: hostData })
  let follower = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: followerData })
  let hostPort = 0
  let followerBase = ''
  const notesVia = (base: string) => createCompanionStorage(base).store<Note>('test.notes')
  const followState = async () => (await fetch(`${followerBase}/api/follow`)).json() as Promise<{ reachable: boolean; pending: number; copy: boolean }>

  afterAll(async () => {
    await follower.stop()
    await host.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('sends what was queued after going home, restarting and joining the same room at another address', async () => {
    hostPort = (await host.start()).port
    followerBase = `http://127.0.0.1:${(await follower.start()).port}`
    expect((await jsonPost(`${followerBase}/api/follow`, { url: `http://127.0.0.1:${hostPort}`, password: 'k7mq-x2pd' })).status).toBe(200)
    await notesVia(followerBase).create({ title: 'Plan' }, { id: 'a' })
    expect((await fetch(`${followerBase}/api/data`)).status).toBe(200)
    expect(await followState()).toMatchObject({ copy: true, pending: 0 })
    await host.stop()

    await notesVia(followerBase).create({ title: 'made while away' }, { id: 'made' })
    await notesVia(followerBase).update('a', { title: 'Plan the trip' })
    expect(await followState()).toMatchObject({ reachable: false, pending: 2, copy: true })
    // Home, then a restart of this PC's companion.
    expect((await jsonPost(`${followerBase}/api/follow`, { url: null })).status).toBe(200)
    await follower.stop()
    follower = createCompanionServer({ port: Number(new URL(followerBase).port), host: '127.0.0.1', dataFile: followerData })
    await follower.start()

    // Meanwhile the room: completed elsewhere (a field this PC didn't touch).
    host = createCompanionServer({ port: hostPort, host: '127.0.0.1', dataFile: hostData })
    await host.start()
    const onHost = createCompanionStorage(`http://127.0.0.1:${hostPort}`)
    await onHost.store<Note & { done?: boolean }>('test.notes').update('a', { done: true })

    // Another room first: refused, since it would drop what is kept for this one.
    const other = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'other', 'data.json') })
    const otherPort = (await other.start()).port
    const refused = await jsonPost(`${followerBase}/api/follow`, { url: `http://127.0.0.1:${otherPort}`, password: 'k7mq-x2pd' })
    // (Both test companions answer to this PC's name — the same room, by name; so this only checks the shape when it is another.)
    if (refused.status === 409) expect(await refused.json()).toMatchObject({ reason: 'drops-kept', pending: 2 })
    else expect(refused.status).toBe(200)
    await other.stop()
    // Joined again — by name this time, not by number: the same PC.
    expect((await jsonPost(`${followerBase}/api/follow`, { url: `http://localhost:${hostPort}`, password: 'k7mq-x2pd' })).status).toBe(200)
    const deadline = Date.now() + 15_000
    while ((await followState()).pending > 0 && Date.now() < deadline) await new Promise((done) => setTimeout(done, 200))
    const rows = (await onHost.store<Note & { done?: boolean }>('test.notes').list()).map((row) => [row.id, row.title, row.done ?? false])
    expect(rows.sort()).toEqual([
      ['a', 'Plan the trip', true],
      ['made', 'made while away', false],
    ])
  }, 40_000)
})

/** A stand-in room: answers like a companion, and can drop answers after acting on them. */
function fakeRoom() {
  const rows = new Map<string, Record<string, unknown>>()
  let mode: 'up' | 'down' | 'drop-answers' = 'up'
  const text = (req: IncomingMessage) =>
    new Promise<string>((done) => {
      let body = ''
      req.on('data', (chunk) => (body += chunk))
      req.on('end', () => done(body))
    })
  const server = createServer(async (req, res) => {
    if (mode === 'down') return req.socket.destroy()
    const url = new URL(req.url ?? '/', 'http://room')
    const send = (status: number, body?: unknown) => {
      if (mode === 'drop-answers' && (req.method === 'PUT' || req.method === 'DELETE')) return req.socket.destroy()
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(body === undefined ? '' : JSON.stringify(body))
    }
    if (url.pathname === '/api/ping') return send(200, { ok: true, app: 'myroom-companion', version: 1, auth: 'local', following: false, name: 'FAKE-ROOM' })
    if (url.pathname === '/api/data') return send(200, { collections: { 'test.notes': [...rows.values()] } })
    if (url.pathname === '/api/collection/test.notes') return send(200, [...rows.values()])
    const record = url.pathname.match(/^\/api\/collection\/test\.notes\/(.+)$/)
    if (!record) return send(404, { error: 'unknown' })
    const id = decodeURIComponent(record[1])
    if (req.method === 'GET') return rows.has(id) ? send(200, rows.get(id)) : send(404, { error: 'not found' })
    if (req.method === 'PUT') {
      const entity = JSON.parse(await text(req)) as Record<string, unknown>
      rows.set(id, entity)
      return send(200, entity)
    }
    if (req.method === 'DELETE') {
      rows.delete(id)
      return send(204)
    }
    send(404, { error: 'unknown' })
  })
  return {
    rows,
    setMode: (next: typeof mode) => (mode = next),
    start: () => new Promise<number>((done) => server.listen(0, '127.0.0.1', () => done((server.address() as { port: number }).port))),
    stop: () => new Promise<void>((done) => server.close(() => done())),
  }
}

describe('answers that never came back', () => {
  const dir = mkdtempSync(join(tmpdir(), 'myroom-lost-'))
  const room = fakeRoom()
  const follower = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'follower', 'data.json') })
  let followerBase = ''
  const pending = async () => ((await (await fetch(`${followerBase}/api/follow`)).json()) as { pending: number; reachable: boolean })
  const caughtUp = async () => {
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      const state = await pending()
      if (state.reachable && state.pending === 0) return
      await new Promise((done) => setTimeout(done, 200))
    }
    throw new Error('never caught up')
  }

  afterAll(async () => {
    await follower.stop()
    await room.stop()
    rmSync(dir, { recursive: true, force: true })
  })

  it('reaches a record whose create landed though its answer never came, when it is deleted after', async () => {
    const port = await room.start()
    followerBase = `http://127.0.0.1:${(await follower.start()).port}`
    expect((await jsonPost(`${followerBase}/api/follow`, { url: `http://127.0.0.1:${port}`, password: 'k7mq-x2pd' })).status).toBe(200)
    expect((await fetch(`${followerBase}/api/data`)).status).toBe(200)
    room.setMode('drop-answers')
    const notes = createCompanionStorage(followerBase).store<Note>('test.notes')
    await notes.create({ title: 'landed, unanswered' }, { id: 'x' })
    expect(room.rows.has('x')).toBe(true)
    await notes.delete('x')
    room.setMode('up')
    await caughtUp()
    expect(room.rows.has('x')).toBe(false)
  }, 30_000)

  it("never takes the room's version of a day for its own after a merge's answer was lost", async () => {
    room.setMode('down')
    expect((await fetch(`${followerBase}/api/collection/test.notes`)).status).toBe(200) // marks it away
    // Here, while apart: a colour for the day. There: the day's note.
    const here = { id: 'day', userId: 'local-user', createdAt: '2026-10-15T08:00:00.000Z', updatedAt: '2026-10-15T08:00:00.000Z', dayColor: 'blue' }
    expect((await fetch(`${followerBase}/api/collection/test.notes/day`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(here) })).status).toBe(200)
    room.rows.set('day', { id: 'day', userId: 'local-user', createdAt: '2026-10-15T09:00:00.000Z', updatedAt: '2026-10-15T09:00:00.000Z', note: 'gym' })
    // The merge goes out and lands, but its answer is lost; then all is well again.
    room.setMode('drop-answers')
    await pending() // the room answers its ping: catching up starts
    const deadline = Date.now() + 15_000
    while (!room.rows.get('day')?.dayColor && Date.now() < deadline) await new Promise((done) => setTimeout(done, 100))
    room.setMode('up')
    await caughtUp()
    expect(room.rows.get('day')).toMatchObject({ note: 'gym', dayColor: 'blue', updatedAt: '2026-10-15T09:00:00.000Z' })
  }, 40_000)

  it('asks before joining another room would drop changes kept for this one', async () => {
    room.setMode('down')
    await createCompanionStorage(followerBase).store<Note>('test.notes').create({ title: 'kept for FAKE-ROOM' }, { id: 'kept' })
    expect((await jsonPost(`${followerBase}/api/follow`, { url: null })).status).toBe(200)
    expect(await (await fetch(`${followerBase}/api/follow`)).json()).toMatchObject({ url: null, pending: 1, kept: { name: 'FAKE-ROOM' } })
    const other = createCompanionServer({ port: 0, host: '127.0.0.1', dataFile: join(dir, 'other', 'data.json') })
    const otherUrl = `http://127.0.0.1:${(await other.start()).port}`
    const refused = await jsonPost(`${followerBase}/api/follow`, { url: otherUrl, password: 'k7mq-x2pd' })
    expect(refused.status).toBe(409)
    expect(await refused.json()).toMatchObject({ reason: 'drops-kept', pending: 1, kept: { name: 'FAKE-ROOM' } })
    expect((await jsonPost(`${followerBase}/api/follow`, { url: otherUrl, password: 'k7mq-x2pd', dropKept: true })).status).toBe(200)
    expect(await (await fetch(`${followerBase}/api/follow`)).json()).toMatchObject({ url: otherUrl, pending: 0 })
    await jsonPost(`${followerBase}/api/follow`, { url: null })
    await other.stop()
  }, 30_000)
})
