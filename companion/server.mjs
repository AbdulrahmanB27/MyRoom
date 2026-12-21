// MyRoom companion: a zero-dependency local server that gives every
// surface (browser, extension, wallpaper) one file-backed dataset.
// It is deliberately a dumb record store — all entity logic (ids,
// timestamps, queries) lives in the shared client-side entityOps, so
// adapters can never drift. See docs/COMPANION.md.
import { execFile } from 'node:child_process'
import { randomInt, timingSafeEqual } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { hostname, networkInterfaces } from 'node:os'
import { dirname, extname, join, normalize, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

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

// ---- sync password ---------------------------------------------------------
// Sharing on the Wi-Fi is gated by one shared secret, so only devices that
// were given it can read or write the dataset. It is a pairing code, not an
// account: the PC that holds the data shows it in Settings, every other
// device types it once. Callers on this PC (loopback) never need it — the
// same PC means same person.
const PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789' // no 0/o/1/l/i lookalikes
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 64
// Printable ASCII only: browsers refuse anything else in a header value,
// and it keeps "length" meaning the same thing in both servers.
const PASSWORD_SHAPE = /^[\x20-\x7e]+$/
export const PASSWORD_RULE = `${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} plain characters (letters, digits, punctuation)`
// Guessing is free until here; after this many wrong passwords from one
// address every answer to it waits a second.
const FREE_GUESSES = 5
const THROTTLE_MS = 1000

/**
 * Move a file that exists but cannot be parsed to `<name>.unreadable`, so
 * the next save starts a fresh one without destroying what was there.
 */
function setAsideUnreadable(file) {
  let size = 0
  try {
    size = statSync(file).size
  } catch {
    return
  }
  if (size === 0) return
  try {
    renameSync(file, `${file}.unreadable`)
    console.error(`[companion] could not parse ${file} — kept aside as ${file}.unreadable, starting empty`)
  } catch {}
}

/** A readable pairing code like `k7mq-x2pd`. */
export function generatePassword() {
  const group = () =>
    Array.from({ length: 4 }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join('')
  return `${group()}-${group()}`
}

/** True for the loopback peer addresses Node reports (IPv4, IPv6, mapped). */
export function isLoopbackAddress(address) {
  if (typeof address !== 'string') return false
  const ip = address.startsWith('::ffff:') ? address.slice(7) : address
  return ip === '::1' || ip.startsWith('127.')
}

/** Trim + shape check; returns the password to store or undefined if unusable. */
export function normalizePassword(value) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed.length < PASSWORD_MIN_LENGTH || trimmed.length > PASSWORD_MAX_LENGTH) return undefined
  if (!PASSWORD_SHAPE.test(trimmed)) return undefined
  return trimmed
}

function bearerToken(req) {
  const header = req.headers.authorization
  return typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : undefined
}

// ---- following another PC --------------------------------------------------
// Two PCs each running a companion have two datasets. "Follow" turns this
// one into a relay: every data request is forwarded to the other PC's
// companion with its sync password, so everything on this PC — wallpaper,
// extension, browser, MCP — shows that room. The room lives on the PC being
// followed; this one keeps a copy of it to carry on with while that PC is
// away (asleep, off the network), and catches up when it is back.
const FOLLOW_TIMEOUT_MS = 8000
// GET /api/follow asks on every look, so Settings can say whether the room is really there.
const FOLLOW_CHECK_TIMEOUT_MS = 2000
/** Data routes that a follower relays; ping, sharing and follow itself stay local. */
const RELAYED = /^\/api\/(data|import|clear|collection(\/|$))/
// Stamped on every relayed request. A companion that follows someone and
// receives a stamped request refuses instead of relaying again — the
// guard that stops A→B→A (or a PC following itself by name) from looping.
const RELAY_HEADER = 'x-myroom-relay'
// Reading the other room and writing this PC's records into it, when they
// are merged: a whole dataset each way, so more time than a relayed request.
const MERGE_TIMEOUT_MS = 120_000
// Settings stay with the room they belong to: a merge never sends them.
const SETTINGS_COLLECTION = 'core.settings'
const PROVIDER_LINKS = 'core.providerLinks'
const PLANNER_ITEMS = new Set(['tasks.tasks', 'calendar.events'])
// How often a follower whose room is away (or has changes of its to take)
// tries again, and how often it refreshes its whole copy while all is well.
const SYNC_EVERY_MS = 5000
const PULL_EVERY_MS = 10 * 60_000
// Relayed requests and catching up carry records — a room's layout with an
// uploaded picture can be megabytes — over whatever link there is (fetch
// itself gives up on a connection after about 10 s).
const RELAY_TIMEOUT_MS = 60_000

/** A record's version as rooms compare them: its `updatedAt` ('' without one); null for no record. */
const versionOf = (entity) => (entity ? String(entity.updatedAt ?? '') : null)
const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Whether two JSON values are the same, whatever order their keys came in. */
function sameValue(a, b) {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, at) => sameValue(item, b[at]))
  }
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key]))
}

const isScalar = (value) => value === null || typeof value !== 'object'
const distinctScalars = (list) => list.every(isScalar) && new Set(list.map((item) => JSON.stringify(item))).size === list.length
const idList = (list) =>
  list.every((item) => isPlainObject(item) && typeof item.id === 'string') && new Set(list.map((item) => item.id)).size === list.length

/**
 * Fields that belong together (companion/coupled-fields.json, read by the
 * Rust companion too), groups that share a field joined into one.
 */
export const COUPLED_FIELDS = (() => {
  const listed = JSON.parse(readFileSync(new URL('./coupled-fields.json', import.meta.url), 'utf8')).groups
  let groups = []
  for (const group of listed) {
    const touching = groups.filter((other) => group.some((key) => other.includes(key)))
    groups = [...groups.filter((other) => !touching.includes(other)), [...new Set([...touching.flat(), ...group])]]
  }
  return groups
})()

/**
 * A value both sides changed, differently, since `before` (undefined: no
 * side had one). Objects merge field by field (`mergeObject`); lists of
 * records with ids by id — what each side added stays, what either side
 * removed goes, one both kept merges; lists of distinct plain values (tags)
 * as sets; lists of one length (a day's hours) place by place; anything else
 * goes to the newer side — or, with nothing before, to whichever side has
 * a value at all.
 */
function mergeValue(before, mine, yours, oursNewer) {
  if (isPlainObject(mine) && isPlainObject(yours) && (before === undefined || isPlainObject(before))) {
    return mergeObject(before ?? {}, mine, yours, oursNewer)
  }
  if (Array.isArray(mine) && Array.isArray(yours) && (before === undefined || Array.isArray(before))) {
    const was = before ?? []
    if (idList(mine) && idList(yours) && idList(was)) {
      const index = (list) => new Map(list.map((item) => [item.id, item]))
      const [had, kept, theirs] = [index(was), index(mine), index(yours)]
      const merged = []
      for (const item of yours) {
        if (had.has(item.id) && !kept.has(item.id)) continue // removed here
        merged.push(kept.has(item.id) ? pick(had.get(item.id), kept.get(item.id), item, oursNewer) : item)
      }
      for (const item of mine) {
        if (!had.has(item.id) && !theirs.has(item.id)) merged.push(item) // added here
      }
      return merged
    }
    if (distinctScalars(mine) && distinctScalars(yours) && distinctScalars(was)) {
      const key = (item) => JSON.stringify(item)
      const [had, kept, theirs] = [new Set(was.map(key)), new Set(mine.map(key)), new Set(yours.map(key))]
      return [
        ...yours.filter((item) => !(had.has(key(item)) && !kept.has(key(item)))),
        ...mine.filter((item) => !had.has(key(item)) && !theirs.has(key(item))),
      ]
    }
    if (mine.length === yours.length && (before === undefined || was.length === mine.length)) {
      return mine.map((_, at) => pick(before === undefined ? undefined : was[at], mine[at], yours[at], oursNewer))
    }
  }
  if (before === undefined && (mine === null || mine === undefined)) return yours
  if (before === undefined && (yours === null || yours === undefined)) return mine
  return oursNewer ? mine : yours
}

/** One value since `before`: the side that changed it, or both merged (`mergeValue`). */
function pick(before, mine, yours, oursNewer) {
  const changedHere = !sameValue(mine, before)
  const changedThere = !sameValue(yours, before)
  if (changedHere && changedThere && !sameValue(mine, yours)) return mergeValue(before, mine, yours, oursNewer)
  return changedHere ? mine : yours
}

/**
 * An object both sides changed: field by field (`pick`), except that a
 * group of fields that belong together (`COUPLED_FIELDS`) which both sides
 * changed comes whole from the newer side. `beforeOf`: each field's value
 * before (the record level asks `mergeRecord`).
 */
function mergeObject(was, ours, theirs, oursNewer, beforeOf = (key) => was[key]) {
  const merged = {}
  const settled = new Set()
  const newer = oursNewer ? ours : theirs
  for (const group of COUPLED_FIELDS) {
    const members = group.filter((key) => key in ours || key in theirs || beforeOf(key) !== undefined)
    if (members.length < 2) continue
    const changedHere = members.some((key) => !sameValue(ours[key], beforeOf(key)))
    const changedThere = members.some((key) => !sameValue(theirs[key], beforeOf(key)))
    if (!changedHere || !changedThere || members.every((key) => sameValue(ours[key], theirs[key]))) continue
    for (const key of members) {
      settled.add(key)
      if (newer[key] !== undefined) merged[key] = newer[key]
    }
  }
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
    if (settled.has(key)) continue
    const value = pick(beforeOf(key), ours[key], theirs[key], oursNewer)
    if (value !== undefined) merged[key] = value
  }
  return merged
}

/**
 * Where things stood before, after a send whose answer never came: what was
 * sent, wherever the room still holds it (a field the send left out and the
 * room lacks too stood absent), and inside objects key by key; elsewhere
 * `was`.
 */
function baseOf(was, sent, theirs) {
  if (sameValue(theirs, sent)) return sent
  if (isPlainObject(was) && isPlainObject(sent) && isPlainObject(theirs)) {
    const base = {}
    for (const key of new Set([...Object.keys(was), ...Object.keys(sent), ...Object.keys(theirs)])) {
      const value = baseOf(was[key], sent[key], theirs[key])
      if (value !== undefined) base[key] = value
    }
    return base
  }
  return was
}

/**
 * One record as this PC made it (`ours`) and as the room has it now
 * (`theirs`), both from `was` (`{}` when neither had it): only what each
 * side changed counts, field by field — a field both changed differently
 * goes to the newer record, fields that belong together move as one, and
 * object and list fields merge inside. `sent`: a record this PC sent whose
 * answer never came — wherever the room still holds what it sent, that is
 * where the field stood before, not a change of the room's. The room's
 * `createdAt` stays; the newer `updatedAt` is kept.
 */
export function mergeRecord(was, ours, theirs, oursNewer, sent = null) {
  const own = (record) => Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'createdAt' && key !== 'updatedAt'))
  const base = sent ? baseOf(own(was), own(sent), own(theirs)) : own(was)
  const merged = mergeObject(base, own(ours), own(theirs), oursNewer)
  const createdAt = theirs.createdAt ?? ours.createdAt
  if (createdAt !== undefined) merged.createdAt = createdAt
  if (ours.updatedAt !== undefined || theirs.updatedAt !== undefined) {
    merged.updatedAt = [versionOf(ours), versionOf(theirs)].sort().at(-1)
  }
  return merged
}

/**
 * A write made to a follower's copy of the room while that room is away,
 * queued for it (docs/COMPANION.md → "When PC 1 is away"). `change`:
 * `{ seq, collection, id, entity, was, sent }` — `entity` null for a
 * delete; `was` the record as the room last had it (null: it had none);
 * `sent` a record sent for it whose answer never came (it may have
 * landed), else null. One entry per record: a later change takes the
 * latest entry's place, keeping its `was` and `sent`, and a record made and
 * deleted while away is never sent — unless it may already have landed.
 * `sending`: the seq of the entry on its way right now, left alone — a
 * change made meanwhile queues behind it.
 */
export function queueChange(queue, change, sending) {
  let at = -1
  for (let index = queue.length - 1; index >= 0; index--) {
    const queued = queue[index]
    if (queued.collection === change.collection && queued.id === change.id && queued.seq !== sending) {
      at = index
      break
    }
  }
  if (at === -1) {
    if (change.entity || change.was !== null || change.sent) queue.push({ ...change, sent: change.sent ?? null })
    return
  }
  const queued = queue[at]
  if (!change.entity && queued.was === null && !queued.sent) queue.splice(at, 1)
  else queue[at] = { ...queued, entity: change.entity }
}

/**
 * What a queued change sends once the room answers again, given its record
 * there now (`theirs`, null for none): `{ put: record }`, `'delete'` or
 * `'skip'`. Only what changed here goes over (`mergeRecord`). A delete wins
 * over an edit, on either side — except a record made here whose sending
 * was cut off, which the room may have deleted meanwhile: it is sent again,
 * a made record being worth more than a deleted one. A record made on both
 * sides (the same id: a day's log, a default made on reading) merges as if
 * both had started from nothing — a value fills in where the other side
 * has none.
 */
export function planFor(change, theirs) {
  const sent = change.sent ?? null
  // The room has the record this PC made and sent: the same one, edited there since or not.
  const delivered =
    change.was === null &&
    sent !== null &&
    theirs !== null &&
    (sameValue(theirs, sent) || (sent.createdAt !== undefined && theirs.createdAt === sent.createdAt))
  if (!change.entity) {
    if (!theirs) return 'skip'
    // Made here: only ever delete the record this PC sent, never the room's own.
    return change.was === null && !delivered ? 'skip' : 'delete'
  }
  if (!theirs) return change.was === null ? { put: change.entity } : 'skip'
  const was = change.was ?? (delivered ? sent : {})
  const merged = mergeRecord(was, change.entity, theirs, versionOf(change.entity) >= versionOf(theirs), sent)
  return sameValue(merged, theirs) ? 'skip' : { put: merged }
}

// The Windows companion reads this same data file. Preserve pairs for review
// when a peer or import changes the content under a previously approved ID.
function pauseLinks(collections, changed) {
  for (const row of Object.values(collections[PROVIDER_LINKS] ?? {})) {
    if (typeof row?.localId === 'string' && changed(row.localId)) row.baseline = ''
  }
}

/** An `/api/import` body applied to collections kept as `{ name: { id: entity } }`. */
function importInto(collections, payload) {
  const mode = payload?.mode === 'replace' ? 'replace' : 'merge'
  const touched = new Set()
  for (const [name, entities] of Object.entries(payload?.collections ?? {})) {
    if (!COLLECTION_NAME.test(name) || !Array.isArray(entities)) continue
    const planner = PLANNER_ITEMS.has(name)
    if (mode === 'replace') {
      if (planner) for (const id of Object.keys(collections[name] ?? {})) touched.add(id)
      collections[name] = {}
    }
    const rows = (collections[name] ??= {})
    for (const entity of entities) {
      if (!entity || typeof entity.id !== 'string') continue
      if (planner) touched.add(entity.id)
      rows[entity.id] = name === PROVIDER_LINKS ? { ...entity, baseline: '' } : entity
    }
  }
  if (touched.size) pauseLinks(collections, (id) => touched.has(id))
}

/** Records keyed by id, from an array of them. */
const byId = (rows) =>
  Object.fromEntries((Array.isArray(rows) ? rows : []).filter((row) => row && typeof row.id === 'string').map((row) => [row.id, row]))

/** `http://host:port` from whatever the user typed, or undefined. */
/**
 * What a merge sends (see `mergeInto`): of this PC's collections, each one's
 * records whose ids the other room's lacks — settings never — and how many.
 * `theirs`: the other room's `/api/data` collections (arrays of records).
 */
export function recordsTheyLack(ours, theirs) {
  const payload = {}
  let count = 0
  for (const [name, rows] of Object.entries(ours)) {
    if (name === SETTINGS_COLLECTION || !COLLECTION_NAME.test(name)) continue
    const present = new Set((Array.isArray(theirs[name]) ? theirs[name] : []).map((row) => row?.id))
    const fresh = Object.entries(rows)
      .filter(([id]) => !present.has(id))
      .map(([, row]) => row)
    if (fresh.length > 0) {
      payload[name] = fresh
      count += fresh.length
    }
  }
  return { payload, count }
}

/**
 * The other room's `migrations` settings record (the one its reads resolve:
 * the newest), with the fold of Schedule's starter copies marked not done.
 */
export function foldAgainMarker(theirs) {
  const markers = (Array.isArray(theirs[SETTINGS_COLLECTION]) ? theirs[SETTINGS_COLLECTION] : []).filter(
    (row) => row?.scope === 'migrations' && row.values && typeof row.values === 'object',
  )
  if (markers.length === 0) return undefined
  const newest = markers.reduce((a, b) => (String(b.updatedAt ?? '') > String(a.updatedAt ?? '') ? b : a))
  return { ...newest, values: { ...newest.values, foldScheduleSeedCopies: false } }
}

export function normalizeFollowUrl(value) {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (!text) return undefined
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `http://${text}`)
    if (!/^https?:$/.test(url.protocol) || !url.hostname) return undefined
    if (!url.port) url.port = String(DEFAULT_PORT)
    return url.origin
  } catch {
    return undefined
  }
}

// ---- this PC on the network ------------------------------------------------
// Joining another PC takes its address, so Settings always shows this PC's
// own, and can sweep the network for other PCs that are sharing — asking
// each one only "are you a companion?", never with the sync password.
const DISCOVER_TIMEOUT_MS = 700
const DISCOVER_PARALLEL = 128

const ipv4ToNumber = (ip) => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0)
const numberToIpv4 = (n) => [24, 16, 8, 0].map((shift) => Math.floor(n / 2 ** shift) % 256).join('.')

/** RFC 1918 — the ranges home and office networks use. Nothing else is ever swept. */
function isPrivateLan(ip) {
  const [a, b] = ip.split('.').map(Number)
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

/**
 * A switch inside this PC — Hyper-V, WSL and Docker ("vEthernet (…)"),
 * VirtualBox, VMware — rather than a network other devices are on. Its
 * private address would otherwise pass for this PC's own.
 */
function isVirtualAdapter(network) {
  return /^vEthernet|virtualbox|vmware|hyper-v|docker|\bwsl\b/i.test(network)
}

/**
 * Home Wi-Fi ranges first (192.168/16, 10/8, 172.16/12), then anything
 * else (a campus network's public address), then 100.64/10 — carrier NAT,
 * where Tailscale lives — and virtual adapters last, so the network the
 * PC is actually plugged into leads.
 */
function addressRank(ip, network) {
  if (isVirtualAdapter(network)) return 5
  const [a, b] = ip.split('.').map(Number)
  if (a === 192 && b === 168) return 0
  if (a === 10) return 1
  if (a === 172 && b >= 16 && b <= 31) return 2
  if (a === 100 && b >= 64 && b <= 127) return 4
  return 3
}

function prefixLength(net) {
  const fromCidr = net.cidr?.split('/')[1]
  if (fromCidr !== undefined) return Number(fromCidr)
  return net.netmask.split('.').reduce((bits, part) => bits + Number(part).toString(2).replaceAll('0', '').length, 0)
}

/**
 * This PC's own IPv4 addresses (no loopback, no self-assigned 169.254) with
 * the network each is on and its prefix length — the address another PC on
 * the same Wi-Fi can use first, ties in interface order.
 */
export function ownAddresses(interfaces = networkInterfaces()) {
  const found = []
  for (const [network, nets] of Object.entries(interfaces)) {
    for (const net of nets ?? []) {
      if (net.family !== 'IPv4' && net.family !== 4) continue
      if (net.internal || net.address.startsWith('127.') || net.address.startsWith('169.254.')) continue
      found.push({ address: net.address, network, prefix: prefixLength(net) })
    }
  }
  return found.sort((a, b) => addressRank(a.address, a.network) - addressRank(b.address, b.network)) // stable
}

/**
 * The addresses a sweep tries: every host of each of this PC's subnets, a
 * bigger one narrowed to the /24 around this PC, point-to-point links
 * (/31, /32 — Tailscale) skipped, this PC's own addresses left out. Only
 * private (RFC 1918) networks are swept: on a campus or café network with
 * public addresses, knocking on 253 strangers' machines is a port scan.
 */
export function sweepCandidates(addresses) {
  const own = new Set(addresses.map((entry) => entry.address))
  const candidates = new Set()
  for (const { address, prefix, network = '' } of addresses) {
    if (!(prefix <= 30) || !isPrivateLan(address) || isVirtualAdapter(network)) continue
    const size = 2 ** (32 - Math.max(prefix, 24))
    const start = ipv4ToNumber(address) - (ipv4ToNumber(address) % size)
    for (let host = start + 1; host < start + size - 1; host++) {
      const ip = numberToIpv4(host)
      if (!own.has(ip)) candidates.add(ip)
    }
  }
  return [...candidates]
}

/**
 * The IPv4 address of every one of *this user's* Tailscale devices that is
 * online, from `tailscale status --json` — PCs that aren't on the same
 * Wi-Fi (a laptop on campus, the PC at home) but can still reach each
 * other. Devices of anyone else — a company tailnet's colleagues, a node
 * shared in by a friend, Mullvad exit nodes — are never asked.
 */
export function tailscalePeerAddresses(status) {
  const owner = status?.Self?.UserID
  if (owner === undefined) return []
  return Object.values(status?.Peer ?? {})
    .filter((peer) => peer?.Online === true && peer.UserID === owner && peer.ShareeNode !== true)
    .map((peer) => (peer.TailscaleIPs ?? []).find((ip) => /^\d+\.\d+\.\d+\.\d+$/.test(ip)))
    .filter(Boolean)
}

const TAILSCALE_COMMANDS = ['tailscale', 'C:\\Program Files\\Tailscale\\tailscale.exe']

/** This PC's Tailscale devices that are online — none when Tailscale isn't here or isn't up. */
async function tailscalePeers() {
  for (const command of TAILSCALE_COMMANDS) {
    const stdout = await new Promise((done) => {
      execFile(command, ['status', '--json'], { timeout: 1500, windowsHide: true }, (error, out) => done(error ? undefined : out))
    })
    if (stdout === undefined) continue
    try {
      return tailscalePeerAddresses(JSON.parse(stdout))
    } catch {
      return []
    }
  }
  return []
}

/** Whether a companion answers at `base`: `{ url, name, following, network }`, or undefined. */
async function pingRoom({ base, network }) {
  try {
    // Never follow a redirect: anything on the network could otherwise
    // bounce the sweep into this PC's own API (and around again).
    const response = await fetch(`${base}/api/ping`, { redirect: 'error', signal: AbortSignal.timeout(DISCOVER_TIMEOUT_MS) })
    const body = await response.json()
    if (body?.app !== 'myroom-companion') return undefined
    const name = typeof body.name === 'string' && body.name ? body.name : new URL(base).hostname
    return { url: base, name, following: body.following === true, ...(network ? { network } : {}) }
  } catch {
    return undefined
  }
}

/** `task` over every item, at most `limit` at a time; results in item order. */
async function inParallel(items, limit, task) {
  const results = []
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await task(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

// ---- browser origin gate ---------------------------------------------------
// Loopback trust means any web page open on this PC could otherwise read
// and rewrite the dataset (CORS `*` lets it see the answers). So browser
// requests must come from the companion's own pages: the app it serves
// (Origin matches Host), the file:// wallpaper (Origin "null") or a browser
// extension. Non-browser callers (the MCP server, curl) send no Origin.
const EXTENSION_ORIGIN = /^(chrome|moz|safari-web)-extension:\/\//

/** The Host header's name part: localhost, an IP literal, `name.local` or a bare machine name. */
export function isTrustedHost(hostHeader) {
  if (typeof hostHeader !== 'string') return false
  const name = hostHeader.startsWith('[')
    ? hostHeader.slice(0, hostHeader.indexOf(']') + 1) // [::1]:13180
    : hostHeader.replace(/:\d+$/, '')
  if (name === 'localhost' || name.startsWith('[')) return true
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(name)) return true
  // A public DNS name could be rebound to 127.0.0.1 by an attacker's page;
  // mDNS `.local` and bare LAN names cannot, so those stay usable.
  return !name.includes('.') || name.endsWith('.local')
}

/** Whether a request's Origin (if any) is one of the companion's own pages. */
export function isAllowedOrigin(origin, hostHeader) {
  if (origin === undefined) return true
  if (typeof origin !== 'string') return false
  if (origin === 'null' || EXTENSION_ORIGIN.test(origin)) return true
  try {
    return new URL(origin).host === hostHeader
  } catch {
    return false
  }
}

// ---- the desktop picture ---------------------------------------------------
// Clear mode shows the modules over the desktop's own wallpaper. Pages
// that cannot see through to the desktop (the new tab, a
// browser tab, the desktop app when see-through fails) borrow it from here.
// Windows keeps a copy of whatever the desktop shows — Spotlight, a
// slideshow, a picture — in TranscodedWallpaper and rewrites it on every
// change. Read-only (never writes, never touches the registry), answered
// to this PC only and never relayed: it is this PC's picture, not room data.

/** Windows' own copy of the current desktop picture; undefined off Windows. */
function defaultDesktopPicture() {
  return process.platform === 'win32' && process.env.APPDATA
    ? join(process.env.APPDATA, 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper')
    : undefined
}

/** Whether `bytes` holds this ASCII text at `at` — byte by byte, so a Uint8Array works as well as a Buffer. */
const asciiAt = (bytes, at, text) => [...text].every((char, index) => bytes[at + index] === char.charCodeAt(0))

/** The image type a file's first bytes announce (the file has no extension), or undefined. */
export function sniffImageType(head) {
  if (!head || head.length < 2) return undefined
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg'
  if (head.length >= 4 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) return 'image/png'
  if (head.length >= 12 && asciiAt(head, 0, 'RIFF') && asciiAt(head, 8, 'WEBP')) return 'image/webp'
  if (head[0] === 0x42 && head[1] === 0x4d) return 'image/bmp'
  return undefined
}

/** Whether an If-None-Match header names this entity tag (weak or strong, or `*`). */
function etagMatches(header, etag) {
  if (typeof header !== 'string') return false
  return header.split(',').some((tag) => {
    const value = tag.trim().replace(/^W\//, '')
    return value === '*' || value === etag
  })
}

export function createCompanionServer({
  port = DEFAULT_PORT,
  host,
  dataFile,
  staticDir,
  lan,
  discoverCandidates,
  desktopPictureFile = defaultDesktopPicture(),
} = {}) {
  // ---- LAN sharing -------------------------------------------------------
  // Off = localhost only (nothing on the network can see the server).
  // On = bound to 0.0.0.0 so devices on the same Wi-Fi share this data,
  // each one authenticating with the sync password. Both persist in
  // companion.json next to the data file; the settings UI drives them
  // live via /api/lan. An explicit `host` option (tests) pins the bind
  // address and disables the rebinding mechanism.
  const configFile = join(dirname(dataFile), 'companion.json')
  function readConfig() {
    let text = ''
    try {
      text = readFileSync(configFile, 'utf8')
    } catch {
      return {}
    }
    try {
      // A byte-order mark (Notepad, PowerShell) is not corruption: the
      // file is hand-edited now and then.
      const parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    } catch {}
    // Unreadable: set it aside rather than merge onto nothing — every
    // save writes back what was read, and would drop the password with
    // the rest.
    setAsideUnreadable(configFile)
    return {}
  }
  const config = readConfig()
  // The saved preference and the effective flag differ only under --lan,
  // which forces sharing for this run without changing the preference.
  let savedLan = config.lan === true
  let lanEnabled = lan ?? savedLan
  let password = normalizePassword(config.password)
  /**
   * The PC this one relays to: `{ url, password, merged }`, or undefined for
   * its own data. `merged`: this PC's own room has been added to that one
   * (once per follow — a second merge would bring back what that room
   * deleted since, as deleted ids leave no trace).
   */
  let follow =
    normalizeFollowUrl(config.follow?.url) && normalizePassword(config.follow?.password)
      ? {
          url: normalizeFollowUrl(config.follow.url),
          password: normalizePassword(config.follow.password),
          merged: config.follow.merged === true,
        }
      : undefined
  const bindHost = () => host ?? (lanEnabled ? '0.0.0.0' : '127.0.0.1')
  function saveConfig() {
    mkdirSync(dirname(configFile), { recursive: true })
    writeFileSync(configFile, JSON.stringify({ ...readConfig(), lan: savedLan, password, follow }))
  }
  // Sharing never runs open: a missing password is generated on the spot
  // (and kept across on/off toggles so paired devices stay paired).
  if (lanEnabled && !password) {
    password = generatePassword()
    saveConfig()
  }

  const callerIsLocal = (req) => isLoopbackAddress(req.socket.remoteAddress)
  function callerHasPassword(req) {
    const given = bearerToken(req)
    if (!password || given === undefined) return false
    const a = Buffer.from(given)
    const b = Buffer.from(password)
    return a.length === b.length && timingSafeEqual(a, b)
  }
  // Wrong guesses per remote address; cleared by a right one.
  const failures = new Map()
  /** 'local' | 'ok' | 'required' | 'off' — and slows a guesser down. */
  async function authorize(req) {
    if (callerIsLocal(req)) return 'local'
    if (!lanEnabled) return 'off'
    const peer = req.socket.remoteAddress
    if (callerHasPassword(req)) {
      failures.delete(peer)
      return 'ok'
    }
    // No password at all is not a guess: another PC's discovery sweep asks
    // without one, and must still get its answer in time.
    if (bearerToken(req) === undefined) return 'required'
    const count = (failures.get(peer) ?? 0) + 1
    failures.set(peer, count)
    if (count === FREE_GUESSES + 1) console.warn(`[companion] repeated wrong sync passwords from ${peer}`)
    if (count > FREE_GUESSES) await new Promise((wake) => setTimeout(wake, THROTTLE_MS))
    return 'required'
  }
  // The configured port while a rebind has the server closed.
  const activePort = () => server.address()?.port ?? port
  function lanState() {
    const addresses = ownAddresses()
    return {
      lan: lanEnabled,
      urls: lanEnabled ? addresses.map(({ address }) => `http://${address}:${activePort()}`) : [],
      password,
      name: hostname(),
      addresses: addresses.map(({ address, network }) => ({ address, network })),
      port: activePort(),
      firewall: false, // only the desktop app can ask Windows (POST /api/firewall)
    }
  }

  // ---- file-backed store -------------------------------------------------
  /** @type {{ collections: Record<string, Record<string, object>> }} */
  let data = { collections: {} }
  if (existsSync(dataFile)) {
    try {
      data = JSON.parse(readFileSync(dataFile, 'utf8'))
      if (!data || typeof data.collections !== 'object') data = { collections: {} }
    } catch {
      // Corrupt file: set it aside (the first save would overwrite it), start empty.
      setAsideUnreadable(dataFile)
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

  // ---- this PC's copy of the room it follows ------------------------------
  // followed.json, next to the data file. Every answer the followed room
  // gives refreshes it; while that room is away the data routes read and
  // write the copy instead — each write queued — and the queue goes over as
  // soon as the room answers again, before the copy is refreshed whole.
  // `away`: why the room can't be reached (a FollowFailure reason), or
  // undefined while it answers. The copy names its room (`url`, and the
  // PC's `name`, which outlives a new address); one kept after going home
  // is read back too, for when the same room is joined again.
  const copyFile = join(dirname(dataFile), 'followed.json')
  const emptyCopy = (url, name) => ({ url, name, synced: false, collections: {}, queue: [], seq: 0 })
  let copy = emptyCopy(follow?.url)
  if (existsSync(copyFile)) {
    try {
      const read = JSON.parse(readFileSync(copyFile, 'utf8'))
      if (read && (!follow || read.url === follow.url) && isPlainObject(read.collections) && Array.isArray(read.queue)) {
        copy = { ...emptyCopy(read.url, read.name), ...read }
      }
    } catch {
      setAsideUnreadable(copyFile)
    }
  }
  // Bumped by every write the room confirms: a read that set out before one
  // must not put the older picture back into the copy.
  let learnedWrites = 0
  let away
  let copyTimer = null
  function flushCopy() {
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = null
    try {
      mkdirSync(dirname(copyFile), { recursive: true })
      writeFileSync(`${copyFile}.tmp`, JSON.stringify(copy))
      renameSync(`${copyFile}.tmp`, copyFile)
    } catch (error) {
      // Full disk, a file held open: tried again in a moment, the copy kept in memory meanwhile.
      console.error(`[companion] could not save ${copyFile}: ${error?.message ?? error}`)
      copyTimer = setTimeout(flushCopy, 5000)
    }
  }
  function saveCopySoon() {
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(flushCopy, 300)
  }
  function applyToCopy(collection, id, entity) {
    const rows = (copy.collections[collection] ??= {})
    if (entity) rows[id] = entity
    else delete rows[id]
  }
  /** Changes still queued stay in the copy whatever the room last said. */
  function reapplyQueue() {
    for (const change of copy.queue) applyToCopy(change.collection, change.id, change.entity)
  }

  // ---- http --------------------------------------------------------------
  function json(res, status, body) {
    // Live data: no browser or service worker may ever serve it stale.
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    })
    res.end(body === undefined ? '' : JSON.stringify(body))
  }
  function readRawBody(req) {
    return new Promise((resolvePromise, reject) => {
      const chunks = []
      req.on('data', (chunk) => chunks.push(chunk))
      req.on('end', () => resolvePromise(Buffer.concat(chunks)))
      req.on('error', reject)
    })
  }
  async function readBody(req) {
    const raw = await readRawBody(req)
    return raw.length ? JSON.parse(raw.toString('utf8')) : undefined
  }

  /**
   * The picture on this PC's desktop right now: `{ version, type, size,
   * bytes?, settled }` (bytes only when asked for), or undefined when there
   * is none to show — no file, an empty one, or a format browsers can't
   * draw. The version is the file's modified time and size, so it moves on
   * every Spotlight rotation or slideshow step. `settled`: the read didn't
   * race Windows rewriting the file — as many bytes as the size said, and
   * the file still that version once read.
   */
  async function readDesktopPicture(withBytes) {
    if (!desktopPictureFile) return undefined
    let handle
    try {
      handle = await open(desktopPictureFile, 'r')
      const stats = await handle.stat()
      if (!stats.isFile() || stats.size === 0) return undefined
      let bytes
      let head
      if (withBytes) {
        bytes = await handle.readFile()
        head = bytes
      } else {
        head = Buffer.alloc(12)
        const { bytesRead } = await handle.read(head, 0, 12, 0)
        head = head.subarray(0, bytesRead)
      }
      const type = sniffImageType(head)
      if (!type) return undefined
      const version = `${Math.trunc(stats.mtimeMs)}-${stats.size}`
      const after = await handle.stat()
      const settled =
        (bytes === undefined || bytes.length === stats.size) && `${Math.trunc(after.mtimeMs)}-${after.size}` === version
      return { version, type, size: bytes?.length ?? stats.size, bytes, settled }
    } catch {
      return undefined
    } finally {
      await handle?.close().catch(() => undefined)
    }
  }

  /**
   * Ask a companion who we are to it, with a password: `{ auth, following, name }`,
   * or `{ reason, error }` (a FollowFailure) when no companion answered.
   */
  async function probeUpstream(url, key, timeoutMs = FOLLOW_TIMEOUT_MS) {
    try {
      const response = await fetch(`${url}/api/ping`, {
        headers: { authorization: `Bearer ${key}` },
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      })
      const body = (await response.json().catch(() => undefined)) ?? {}
      if (response.status === 403 && body.error === 'unexpected host') {
        return { reason: 'host-name', error: `${url} won't answer to that name — use its IP address or plain PC name` }
      }
      if (!response.ok || body.app !== 'myroom-companion') {
        return { reason: 'not-myroom', error: `${url} is not a MyRoom companion` }
      }
      const name = typeof body.name === 'string' && body.name ? body.name : undefined
      return { auth: body.auth ?? 'local', following: body.following === true, name }
    } catch {
      return { reason: 'unreachable', error: `couldn't reach ${url} — is that PC awake, on this network, and sharing?` }
    }
  }

  /** Every address this PC answers to without asking DNS. */
  const ownHosts = () =>
    new Set([
      'localhost',
      '127.0.0.1',
      '::1',
      ...Object.values(networkInterfaces())
        .flat()
        .filter(Boolean)
        .map((net) => net.address),
    ])
  const hostOf = (target) => target.hostname.replace(/^\[|\]$/g, '')

  /** Whether a follow target is this very companion (by any of its addresses). */
  async function isSelf(url) {
    const target = new URL(url)
    if (Number(target.port) !== activePort()) return false
    const own = ownHosts()
    if (own.has(hostOf(target))) return true
    try {
      const resolved = await lookup(hostOf(target), { all: true })
      return resolved.some((entry) => own.has(entry.address))
    } catch {
      return false
    }
  }

  /**
   * Other companions this PC can reach: its own private network(s), swept,
   * and its Tailscale devices. `{ url, name, following, network }` by name.
   */
  async function discover() {
    const own = ownHosts()
    let targets
    if (discoverCandidates) {
      targets = discoverCandidates()
        .filter((base) => {
          const target = new URL(base)
          return !(Number(target.port) === activePort() && own.has(hostOf(target)))
        })
        .map((base) => ({ base }))
    } else {
      const seen = new Set()
      targets = []
      const add = (ip, network) => {
        if (own.has(ip) || seen.has(ip)) return
        seen.add(ip)
        targets.push({ base: `http://${ip}:${DEFAULT_PORT}`, network })
      }
      for (const entry of ownAddresses()) for (const ip of sweepCandidates([entry])) add(ip, entry.network)
      for (const ip of await tailscalePeers()) add(ip, 'Tailscale')
    }
    const answers = await inParallel(targets, DISCOVER_PARALLEL, pingRoom)
    return answers.filter(Boolean).sort((a, b) => byText(a.name, b.name) || byText(a.url, b.url))
  }

  /**
   * This PC's own records, added to the room at `url` (its sync code `key`):
   * every record that room lacks, collection by collection, by id. Never
   * its settings — that room's look and choices stay its own — and never a
   * record it already has: an id both hold is one record, and the other
   * room's copy stands. Made of requests every companion answers
   * (`/api/data`, a merging `/api/import`), so the other PC needs no
   * update. `{ count }` of records sent, or `{ reason, error }`. Same as
   * the desktop app's `merge_into`.
   */
  async function mergeInto(url, key) {
    const headers = { authorization: `Bearer ${key}` }
    let theirs
    try {
      const response = await fetch(`${url}/api/data`, { headers, redirect: 'error', signal: AbortSignal.timeout(MERGE_TIMEOUT_MS) })
      if (!response.ok) {
        return { reason: 'merge-failed', error: `the room on ${url} answered ${response.status} when asked for its data` }
      }
      theirs = (await response.json())?.collections ?? {}
    } catch {
      return { reason: 'unreachable', error: `couldn't read the room on ${url}` }
    }
    const { payload, count } = recordsTheyLack(data.collections, theirs)
    if (count === 0) return { count }
    // Schedule's starter categories, seeded on each PC under random ids
    // before 0.1.7, would now be there twice: have that room's boot fold
    // the copies again (its migration flag says it already did).
    if (payload['schedule.categories']) {
      const marker = foldAgainMarker(theirs)
      if (marker) payload[SETTINGS_COLLECTION] = [marker]
    }
    try {
      const response = await fetch(`${url}/api/import`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ collections: payload, mode: 'merge' }),
        redirect: 'error',
        signal: AbortSignal.timeout(MERGE_TIMEOUT_MS),
      })
      if (!response.ok) {
        return { reason: 'merge-failed', error: `the room on ${url} answered ${response.status} when given this PC's records` }
      }
    } catch {
      return { reason: 'unreachable', error: `couldn't write to the room on ${url}` }
    }
    return { count }
  }

  /**
   * One request to the followed room: `{ status, text }` as it answered, or
   * `{ away }` — why it can't be used now: not reached, the sync password
   * turned away, or it follows another PC itself.
   */
  async function askFollowed(target, method, path, body, timeoutMs = FOLLOW_TIMEOUT_MS) {
    let response
    let text
    try {
      response = await fetch(`${target.url}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${target.password}`,
          [RELAY_HEADER]: '1',
          ...(body && body.length ? { 'content-type': 'application/json' } : {}),
        },
        body: body && body.length ? body : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      })
      text = await response.text()
    } catch {
      // Not reached — or the answer broke off, or took too long to come.
      return { away: 'unreachable' }
    }
    // Never relay a 401: the client would treat it as its own password
    // going stale. The follower's Settings shows the real reason instead.
    if (response.status === 401 || response.status === 403) return { away: 'wrong-password' }
    // The followed PC follows another itself now: a loop guard (508), or the
    // answer it gives a device that paired with it (409 "follows") — which
    // is for phones, never for this PC's own pages.
    let reason
    try {
      reason = response.status === 409 ? JSON.parse(text)?.reason : undefined
    } catch {
      reason = undefined
    }
    if (response.status === 508 || reason === 'follows') return { away: 'is-follower' }
    return { status: response.status, text }
  }

  const awayError = (url) =>
    away === 'wrong-password'
      ? `the room on ${url} refused the sync password — check it under Settings`
      : away === 'is-follower'
        ? `the room on ${url} follows another PC — follow that one instead`
        : `couldn't reach the room on ${url}`

  /** A data request on a follower: relayed while the room answers, from the copy while it is away. */
  async function followed(req, res, pathname, parts) {
    const target = follow
    const search = new URL(req.url, 'http://localhost').search
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readRawBody(req)
    // Sent, but its answer never came: a record put may be there already.
    let mayHaveLanded = false
    // Changes made while away go over before anything else is asked: until
    // then, the room would answer without them.
    if (!away && copy.queue.length === 0) {
      const writesBefore = learnedWrites
      const answer = await askFollowed(target, req.method, `${pathname}${search}`, body, RELAY_TIMEOUT_MS)
      if (!answer.away) {
        learn(target, writesBefore, req.method, pathname, parts, body, answer)
        res.writeHead(answer.status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        return res.end(answer.text)
      }
      if (follow === target) away = answer.away
      mayHaveLanded = answer.away === 'unreachable' && req.method === 'PUT'
    } else {
      syncSoon()
    }
    if (follow !== target || copy.url !== target.url || !copy.synced) return json(res, 502, { error: awayError(target.url) })
    return fromCopy(res, req.method, pathname, parts, body, target.url, mayHaveLanded)
  }

  /**
   * What an answer the followed room gave says about it, kept in the copy —
   * if the copy is still of that room (`target`), and, for a read, if no
   * write it confirmed came in since the read set out (`writesBefore`).
   */
  function learn(target, writesBefore, method, pathname, parts, body, answer) {
    const ok = answer.status >= 200 && answer.status < 300
    if (copy.url !== target.url) return
    if (method === 'GET' && learnedWrites !== writesBefore) return
    if (method !== 'GET' && ok) learnedWrites++
    // A read that finds the copy as it is changes nothing — nor rewrites
    // followed.json (a room's layout can carry a picture of many megabytes).
    try {
      if (pathname === '/api/data' && method === 'GET' && ok) {
        const collections = Object.fromEntries(Object.entries(JSON.parse(answer.text).collections ?? {}).map(([name, rows]) => [name, byId(rows)]))
        pulledAt = Date.now()
        if (copy.synced && sameValue(collections, copy.collections)) return
        copy.collections = collections
        copy.synced = true
      } else if (pathname === '/api/clear' && method === 'POST' && ok) {
        copy.collections = {}
      } else if (pathname === '/api/import' && method === 'POST' && ok) {
        importInto(copy.collections, JSON.parse(body.toString('utf8')))
      } else if (parts[1] === 'collection' && parts[2] && COLLECTION_NAME.test(parts[2])) {
        const name = parts[2]
        const id = parts[3] && decodeURIComponent(parts[3])
        const rows = copy.collections[name] ?? {}
        if (!id && method === 'GET' && ok) {
          const next = byId(JSON.parse(answer.text))
          if (sameValue(next, rows)) return
          copy.collections[name] = next
        } else if (id && (method === 'GET' || method === 'PUT') && ok) {
          const entity = JSON.parse(answer.text)
          if (sameValue(entity, rows[id])) return
          applyToCopy(name, id, entity)
        } else if (id && ((method === 'GET' && answer.status === 404) || (method === 'DELETE' && ok))) {
          if (!Object.hasOwn(rows, id)) return
          applyToCopy(name, id, null)
        } else {
          return
        }
      } else {
        return
      }
    } catch {
      return
    }
    reapplyQueue()
    saveCopySoon()
  }

  /**
   * The data routes, answered from the copy while the room is away; writes
   * are queued for it. `mayHaveLanded`: a record put that was sent and whose
   * answer never came — if it is new, the room may have it already.
   */
  function fromCopy(res, method, pathname, parts, body, url, mayHaveLanded) {
    if (pathname === '/api/data' && method === 'GET') {
      const collections = Object.fromEntries(Object.entries(copy.collections).map(([name, rows]) => [name, Object.values(rows)]))
      return json(res, 200, { collections })
    }
    if (parts[1] === 'collection' && parts[2] && COLLECTION_NAME.test(parts[2])) {
      const name = parts[2]
      const id = parts[3] && decodeURIComponent(parts[3])
      const rows = copy.collections[name] ?? {}
      if (!id && method === 'GET') return json(res, 200, Object.values(rows))
      if (id && method === 'GET') return rows[id] ? json(res, 200, rows[id]) : json(res, 404, { error: 'not found' })
      if (id && (method === 'PUT' || method === 'DELETE')) {
        let entity = null
        if (method === 'PUT') {
          try {
            entity = JSON.parse(body?.toString('utf8') ?? '')
          } catch {
            entity = undefined
          }
          if (!isPlainObject(entity) || entity.id !== id) return json(res, 400, { error: 'entity id mismatch' })
        }
        const sent = mayHaveLanded && entity ? entity : null
        queueChange(copy.queue, { seq: ++copy.seq, collection: name, id, entity, was: rows[id] ?? null, sent }, sending)
        applyToCopy(name, id, entity)
        saveCopySoon()
        return entity ? json(res, 200, entity) : json(res, 204)
      }
    }
    // A whole import, or clearing everything, waits for the room itself.
    if (pathname === '/api/import' || pathname === '/api/clear') {
      return json(res, 503, { error: `${awayError(url)} — try again once it's back` })
    }
    return json(res, 404, { error: 'unknown api route' })
  }

  // Catching up: the queue goes over one change at a time (each checked
  // against the room's record now — `planFor`), then the whole room comes
  // back into the copy. One run at a time; a room still away ends it, to
  // be tried again `SYNC_EVERY_MS` later.
  let syncing
  let sending
  let pulledAt = 0
  const syncNow = () =>
    (syncing ??= catchUp()
      .catch(() => {
        away ??= 'unreachable'
      })
      .finally(() => (syncing = undefined)))
  function syncSoon() {
    if (follow && !away) void syncNow()
  }
  async function catchUp() {
    const target = follow
    if (!target) return
    const gone = () => follow !== target
    while (copy.queue.length) {
      const change = copy.queue[0]
      const path = `/api/collection/${change.collection}/${encodeURIComponent(change.id)}`
      sending = change.seq
      try {
        const now = await askFollowed(target, 'GET', path, undefined, RELAY_TIMEOUT_MS)
        if (gone()) return
        let theirs = null
        try {
          if (now.status === 200) theirs = JSON.parse(now.text)
        } catch {
          now.status = 0
        }
        if (now.away || (now.status !== 200 && now.status !== 404)) {
          away = now.away ?? 'unreachable'
          return
        }
        const plan = planFor(change, theirs)
        if (plan !== 'skip') {
          const body = plan === 'delete' ? undefined : Buffer.from(JSON.stringify(plan.put))
          const sent = await askFollowed(target, plan === 'delete' ? 'DELETE' : 'PUT', path, body, RELAY_TIMEOUT_MS)
          if (gone()) return
          if (sent.away || sent.status >= 500) {
            // The record sent may have landed all the same. From now on the
            // entry is that record, made against the room's as it was: the
            // next try finds it there (nothing to do), or not (sent again),
            // or there and edited since (merged with what the room changed).
            if (plan !== 'delete' && copy.queue[0]?.seq === change.seq) {
              copy.queue[0] = { ...copy.queue[0], entity: plan.put, was: theirs, sent: plan.put }
              const later = copy.queue.some((other, at) => at > 0 && other.collection === change.collection && other.id === change.id)
              if (!later) applyToCopy(change.collection, change.id, plan.put)
              saveCopySoon()
            }
            away = sent.away ?? 'unreachable'
            return
          }
          if (sent.status < 300) learnedWrites++
          // Any other refusal (a record the room won't take) is not worth
          // holding the rest of the queue for.
        }
        if (copy.queue[0]?.seq === change.seq) copy.queue.shift()
        saveCopySoon()
      } finally {
        sending = undefined
      }
    }
    const writesBefore = learnedWrites
    const all = await askFollowed(target, 'GET', '/api/data', undefined, RELAY_TIMEOUT_MS)
    if (gone()) return
    if (all.away || all.status !== 200) {
      away = all.away ?? 'unreachable'
      return
    }
    away = undefined
    // Answered: the next whole pull is due in PULL_EVERY_MS, even when this
    // one is set aside for a write that came in meanwhile.
    pulledAt = Date.now()
    learn(target, writesBefore, 'GET', '/api/data', ['api', 'data'], undefined, all)
  }
  const syncTimer = setInterval(() => {
    if (follow && (away || copy.queue.length || !copy.synced || Date.now() - pulledAt > PULL_EVERY_MS)) void syncNow()
  }, SYNC_EVERY_MS)
  syncTimer.unref?.()

  async function handleApi(req, res, pathname) {
    const parts = pathname.split('/').filter(Boolean) // ['api', ...]
    if (!isTrustedHost(req.headers.host)) return json(res, 403, { error: 'unexpected host' })
    if (!isAllowedOrigin(req.headers.origin, req.headers.host)) {
      return json(res, 403, { error: 'origin not allowed' })
    }
    const auth = await authorize(req)
    const local = auth === 'local'
    // Discovery stays open: it tells a device whether it still owes the
    // password, and reveals nothing but "a MyRoom companion lives here, on
    // this PC" — the name another PC's sweep lists it by.
    if (pathname === '/api/ping' && req.method === 'GET') {
      return json(res, 200, {
        ok: true,
        app: 'myroom-companion',
        version: 1,
        auth,
        following: follow !== undefined,
        name: hostname(),
      })
    }
    // Sharing and the password are managed on the PC that holds the data.
    if (pathname === '/api/lan' && !local) {
      return json(res, 403, { error: 'sharing is managed on the PC that holds the data' })
    }
    if (pathname === '/api/lan' && req.method === 'GET') {
      return json(res, 200, lanState())
    }
    if (pathname === '/api/follow' && !local) {
      return json(res, 403, { error: 'following is managed on this PC' })
    }
    if (pathname === '/api/follow' && req.method === 'GET') {
      const current = follow
      if (!current) {
        // Changes kept for a room left: joining another would drop them.
        const waiting = copy.queue.length ? { pending: copy.queue.length, kept: { url: copy.url, name: copy.name } } : {}
        return json(res, 200, { url: null, ...waiting })
      }
      // Not just "is it there": a PC that answers but turns the stored code
      // away (its code changed) or now shows another room needs different
      // advice from one that is off.
      const probe = await probeUpstream(current.url, current.password, FOLLOW_CHECK_TIMEOUT_MS)
      const problem =
        probe.reason ??
        (probe.auth === 'required'
          ? 'wrong-password'
          : probe.auth === 'off'
            ? 'sharing-off'
            : probe.following
              ? 'is-follower'
              : undefined)
      if (problem === undefined && probe.name && copy.url === current.url && copy.name == null) {
        copy.name = probe.name
        saveCopySoon()
      }
      if (problem === undefined && (away || copy.queue.length)) {
        away = undefined
        void syncNow()
      }
      return json(res, 200, {
        url: current.url,
        name: probe.name,
        reachable: problem === undefined,
        problem,
        merged: current.merged,
        pending: copy.queue.length,
        copy: copy.synced,
      })
    }
    if (pathname === '/api/follow' && req.method === 'POST') {
      const body = await readBody(req)
      if (body?.url === null) {
        // The copy stays on disk: following the same room again carries on from it.
        follow = undefined
        away = undefined
        saveConfig()
        return json(res, 200, { url: null })
      }
      // Every refusal says which kind it is, so Settings can give the right advice.
      const refuse = (status, reason, error) => json(res, status, { error, reason })
      const url = normalizeFollowUrl(body?.url)
      const key = normalizePassword(body?.password)
      if (!url) return refuse(400, 'bad-address', "enter the other PC's address, like 192.168.1.20")
      if (!key) return refuse(400, 'bad-password', `password must be ${PASSWORD_RULE}`)
      if (await isSelf(url)) return refuse(400, 'self', "that's this PC — enter the other one's address")
      const probe = await probeUpstream(url, key)
      if (probe.reason) return refuse(502, probe.reason, probe.error)
      if (probe.auth === 'required') return refuse(401, 'wrong-password', "that PC's sync password didn't match")
      if (probe.auth === 'off') return refuse(409, 'sharing-off', 'sharing is switched off on that PC')
      if (probe.following) return refuse(409, 'is-follower', 'that PC follows another room itself — join that one instead')
      // A copy of another room is no use here; one of this room carries on,
      // its queue first: followed before (even from another address — the
      // same PC, by name, at home and over Tailscale), or its code put right.
      // Another PC answering at an address once followed is another room.
      const sameRoom =
        copy.url === url ? !(probe.name && copy.name && copy.name !== probe.name) : Boolean(probe.name && copy.name === probe.name)
      if (!sameRoom && copy.queue.length && body?.dropKept !== true) {
        return json(res, 409, {
          error: `${copy.queue.length} changes made for ${copy.name ?? copy.url} haven't reached it — joining another room drops them`,
          reason: 'drops-kept',
          pending: copy.queue.length,
          kept: { url: copy.url, name: copy.name },
        })
      }
      // Asked to: this PC's own records go into that room first, and a merge
      // that fails leaves this PC as it was.
      let merged
      if (body?.merge === true) {
        const result = await mergeInto(url, key)
        if (result.reason) return refuse(502, result.reason, result.error)
        merged = result.count
      }
      follow = { url, password: key, merged: merged !== undefined }
      saveConfig()
      if (!sameRoom) copy = emptyCopy(url, probe.name)
      else copy = { ...copy, url, name: copy.name ?? probe.name }
      saveCopySoon()
      away = undefined
      void syncNow()
      return json(res, 200, { url, name: probe.name, ...(merged === undefined ? {} : { merged }) })
    }
    if (pathname === '/api/follow/merge' && !local) {
      return json(res, 403, { error: 'following is managed on this PC' })
    }
    if (pathname === '/api/follow/merge' && req.method === 'POST') {
      // Already following: add this PC's own records to that room now.
      if (!follow) return json(res, 409, { error: 'this PC shows its own room', reason: 'not-following' })
      if (follow.merged) {
        return json(res, 409, { error: "this PC's own room was added to that one already", reason: 'already-merged' })
      }
      const result = await mergeInto(follow.url, follow.password)
      if (result.reason) return json(res, 502, { error: result.error, reason: result.reason })
      follow = { ...follow, merged: true }
      saveConfig()
      return json(res, 200, { merged: result.count })
    }
    if (pathname === '/api/discover' && !local) {
      return json(res, 403, { error: 'looking for other PCs is done on this PC' })
    }
    if (pathname === '/api/discover' && req.method === 'GET') {
      return json(res, 200, { found: await discover() })
    }
    // Reminders (docs/COMPANION.md → "Reminders") are raised by the desktop
    // app, which keeps a page's plan and shows Windows notifications. This
    // script can show none, and says so: a page then raises its own while it
    // is open. Like the app's routes, only for this PC and never relayed.
    if (pathname === '/api/reminders') {
      if (!local) return json(res, 403, { error: "reminders are each device's own" })
      if (req.method === 'GET') return json(res, 200, { supported: false })
    }
    // The desktop picture (clear mode) belongs to the PC it is on: never to
    // another device, however paired, and never relayed to a followed PC.
    if (pathname === '/api/desktop-picture' || pathname === '/api/desktop-picture/image') {
      if (!local) return json(res, 403, { error: 'the desktop picture stays on its own PC' })
      if (pathname === '/api/desktop-picture' && req.method === 'GET') {
        const picture = await readDesktopPicture(false)
        return json(res, 200, picture ? { available: true, version: picture.version, type: picture.type } : { available: false })
      }
      if (pathname === '/api/desktop-picture/image' && (req.method === 'GET' || req.method === 'HEAD')) {
        const picture = await readDesktopPicture(req.method === 'GET')
        if (!picture) return json(res, 404, { error: 'no desktop picture' })
        const etag = `"${picture.version}"`
        // A URL naming this version can be kept for good; anything else must ask again.
        const asked = new URL(req.url, 'http://localhost').searchParams.get('v')
        const headers = {
          etag,
          'cache-control': asked === picture.version ? 'private, max-age=31536000, immutable' : 'no-cache',
        }
        if (etagMatches(req.headers['if-none-match'], etag)) {
          res.writeHead(304, headers)
          return res.end()
        }
        // A read that raced a rewrite is sent but never named or kept: no
        // entity tag to revalidate it by, and asked about again next time.
        const caching = picture.settled ? headers : { 'cache-control': 'no-cache' }
        res.writeHead(200, { ...caching, 'content-type': picture.type, 'content-length': picture.size })
        return res.end(picture.bytes)
      }
    }
    if (pathname === '/api/lan' && req.method === 'POST') {
      const body = await readBody(req)
      if (body?.password !== undefined) {
        const next = normalizePassword(body.password)
        if (!next) return json(res, 400, { error: `password must be ${PASSWORD_RULE}` })
        password = next
      }
      if (body?.regenerate === true) password = generatePassword()
      const nextLan = typeof body?.lan === 'boolean' ? body.lan : lanEnabled
      if (nextLan && !password) password = generatePassword()
      // A pinned host (tests) never rebinds — the flag is only persisted.
      const rebind = host === undefined && nextLan !== lanEnabled
      lanEnabled = nextLan
      savedLan = nextLan
      saveConfig()
      if (rebind) {
        // Respond first, then rebind on the new address.
        setTimeout(() => {
          server.close(() => server.listen(port, bindHost()))
          server.closeAllConnections?.()
        }, 120)
      }
      return json(res, 200, lanState())
    }
    if (auth === 'off') return json(res, 401, { error: 'sharing is switched off' })
    if (auth === 'required') return json(res, 401, { error: 'sync password required' })
    if (follow && RELAYED.test(pathname)) {
      // A follower has nothing of its own to hand out: devices that paired
      // with it must pair with the PC it follows instead.
      if (!local) {
        return json(res, 409, {
          error: 'this PC follows another room — pair with that PC instead',
          reason: 'follows',
          follow: follow.url,
        })
      }
      if (req.headers[RELAY_HEADER]) return json(res, 508, { error: 'relay loop: this PC follows another PC' })
      return followed(req, res, pathname, parts)
    }
    if (pathname === '/api/data' && req.method === 'GET') {
      const collections = Object.fromEntries(
        Object.entries(data.collections).map(([name, rows]) => [name, Object.values(rows)]),
      )
      return json(res, 200, { collections })
    }
    if (pathname === '/api/import' && req.method === 'POST') {
      importInto(data.collections, await readBody(req))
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
      const trusted = local && req.headers[RELAY_HEADER] === undefined
        && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(req.headers.origin ?? '')
      if (!id && req.method === 'GET') return json(res, 200, Object.values(table(name)))
      if (id && req.method === 'GET') {
        const entity = table(name)[id]
        return entity ? json(res, 200, entity) : json(res, 404, { error: 'not found' })
      }
      if (id && (req.method === 'PUT' || req.method === 'POST')) {
        const body = await readBody(req)
        const conditional = req.method === 'POST'
        const entity = conditional ? body?.entity : body
        if (!entity || entity.id !== id) return json(res, 400, { error: 'entity id mismatch' })
        if (conditional && (!isPlainObject(body.expected) || !isDeepStrictEqual(table(name)[id], body.expected))) {
          return json(res, 412, { error: 'record changed' })
        }
        if (!trusted) {
          if (name === PROVIDER_LINKS) entity.baseline = ''
          else if (PLANNER_ITEMS.has(name)) pauseLinks(data.collections, (key) => key === id)
        }
        table(name)[id] = entity
        scheduleSave()
        return json(res, 200, entity)
      }
      if (id && req.method === 'DELETE') {
        if (!trusted && PLANNER_ITEMS.has(name)) pauseLinks(data.collections, (key) => key === id)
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
    const isFile = (path) => statSync(path, { throwIfNoEntry: false })?.isFile() === true
    let filePath = resolve(staticDir, `.${normalize(requested)}`)
    const inside = filePath.startsWith(resolve(staticDir))
    // A folder with a page of its own is a module app (tasks/, written by
    // the build — docs/DEVELOPING.md → "Module apps"): its address is the
    // folder with its slash. Without the slash, everything the page loads
    // from beside itself would be looked for one folder off.
    if (inside && isFile(join(filePath, 'index.html'))) {
      if (!pathname.endsWith('/')) {
        res.writeHead(301, { location: `/${relative(resolve(staticDir), filePath).split(sep).join('/')}/` })
        return res.end()
      }
      filePath = join(filePath, 'index.html')
    }
    if (!inside || !isFile(filePath)) {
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
    // Open CORS lets the extension and file:// wallpaper in; the sync
    // password (not the origin) is what gates remote callers.
    res.setHeader('access-control-allow-origin', '*')
    res.setHeader('access-control-allow-methods', 'GET,PUT,POST,DELETE,OPTIONS')
    res.setHeader('access-control-allow-headers', 'content-type, authorization')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      return res.end()
    }
    const pathname = new URL(req.url, 'http://localhost').pathname
    const handle = pathname.startsWith('/api/') ? handleApi : handleStatic
    Promise.resolve(handle(req, res, pathname)).catch((error) => {
      const status = error instanceof SyntaxError ? 400 : 500 // unparseable body vs our bug
      json(res, status, { error: String(error?.message ?? error) })
    })
  })

  return {
    server,
    flush,
    /** Write the copy of a followed room now, if it has changes waiting. */
    flushCopy: () => copyTimer && flushCopy(),
    start: () =>
      new Promise((resolvePromise, reject) => {
        server.once('error', reject)
        server.listen(port, bindHost(), () => resolvePromise({ port: server.address().port }))
      }),
    stop: () =>
      new Promise((resolvePromise) => {
        clearInterval(syncTimer)
        flush()
        if (copyTimer) flushCopy()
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
    // Clear mode's desktop picture; defaults to Windows' own copy (TranscodedWallpaper).
    desktopPictureFile: arg('--desktop-picture'),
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
      companion.flushCopy()
      process.exit(0)
    })
  }
}
