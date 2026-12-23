import { onlineRequest } from './client'

type Request = typeof onlineRequest
type Rows<T> = { data: T[]; nextPageCursor?: string | null }
export interface Experience {
  id: number
  name: string
  playing: number
  visits: number
  favoritedCount: number
  creator: { id: number; type: string; name: string }
  maxPlayers?: number
  genre_l1?: string
  genre?: string
  created?: string
  updated?: string
}

export interface Votes { up: number; down: number }

function numericId(input: string) {
  return /^[1-9][0-9]{0,15}$/.test(input) && Number.isSafeInteger(Number(input))
}

export function gameIdentifier(value: string) {
  const input = value.trim()
  if (numericId(input)) return { universe: input }
  try {
    const url = new URL(input)
    const place = url.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?games\/(\d+)(?:\/|$)/i)?.[1]
    if (url.protocol === 'https:' && ['www.roblox.com', 'roblox.com'].includes(url.host) && place && numericId(place)) {
      return { place }
    }
  } catch {
    // Invalid input is explained below. Never fetch the pasted URL.
  }
  throw new Error('Enter a roblox.com/games link or a universe ID.')
}

export async function publicGame(input: string, request: Request = onlineRequest) {
  const { universe, place } = gameIdentifier(input)
  const id = universe ?? String((await request<{ universeId: number }>(
    'roblox', '/universes/v1/places/' + place + '/universe',
  )).universeId)
  if (!numericId(id)) throw new Error('Could not resolve this place. Try its universe ID.')
  const result = await request<Rows<Experience>>('roblox', '/v1/games?universeIds=' + id)
  const game = result.data.find(row => String(row.id) === id)
  if (!game) throw new Error('No public experience found for that universe.')
  return game
}

/** Up to 100 public games by universe ID, for the ones someone follows. Needs no sign-in. */
export async function publicGames(ids: string[], request: Request = onlineRequest) {
  const wanted = ids.filter(numericId).slice(0, 100)
  if (!wanted.length) return []
  return (await request<Rows<Experience>>('roblox', '/v1/games?' + new URLSearchParams({ universeIds: wanted.join(',') }))).data
}

/** Likes and dislikes by universe ID: public, so no account goes with them. */
export async function gameVotes(ids: (string | number)[], request: Request = onlineRequest) {
  const votes = new Map<number, Votes>()
  const wanted = ids.map(String).filter(numericId)
  for (let i = 0; i < wanted.length; i += 100) {
    const page = await request<Rows<{ id: number; upVotes: number; downVotes: number }>>(
      'roblox', '/v1/games/votes?' + new URLSearchParams({ universeIds: wanted.slice(i, i + 100).join(',') }))
    for (const { id, upVotes, downVotes } of page.data) votes.set(id, { up: upVotes, down: downVotes })
  }
  return votes
}

export async function creatorGames(account: string, cursor?: string, request: Request = onlineRequest) {
  if (!numericId(account)) throw new Error('Please sign in to Roblox again.')
  const query = new URLSearchParams({ accessFilter: 'Public', sortOrder: 'Desc', limit: '10' })
  if (cursor) query.set('cursor', cursor)
  const options = { expectedAccount: account }
  const list = await request<Rows<Pick<Experience, 'id' | 'creator'>>>(
    'roblox', '/v2/users/' + account + '/games?' + query, options,
  )
  const mine = (game: Pick<Experience, 'id' | 'creator'>) =>
    game.creator.type === 'User' && String(game.creator.id) === account && numericId(String(game.id))
  const ids = list.data.filter(mine).map(game => game.id)
  const detail = ids.length ? await request<Rows<Experience>>(
    'roblox', '/v1/games?' + new URLSearchParams({ universeIds: ids.join(',') }), options,
  ) : { data: [] }
  return {
    games: detail.data.filter(game => mine(game) && ids.includes(game.id)),
    next: list.nextPageCursor && list.nextPageCursor !== cursor ? list.nextPageCursor : undefined,
  }
}

export interface PlayApp {
  packageName: string
  displayName: string
}

export async function playApps(account: string, request: Request = onlineRequest) {
  const apps: PlayApp[] = []
  const seen = new Set<string>()
  let path = '/v1beta1/apps:search?pageSize=100'
  while (path) {
    if (seen.has(path) || seen.size >= 50) throw new Error('Could not load the complete app list. Please try again.')
    seen.add(path)
    const page = await request<{ apps?: PlayApp[]; nextPageToken?: string }>('play', path, { expectedAccount: account })
    apps.push(...(page.apps ?? []))
    path = page.nextPageToken ? '/v1beta1/apps:search?' + new URLSearchParams({ pageSize: '100', pageToken: page.nextPageToken }) : ''
  }
  return apps
}

export const vitals = {
  // Play may show an app less once its user-perceived rate passes this share of daily users.
  crashRate: { label: 'Crashes', perceived: 'userPerceivedCrashRate', limit: 0.0109 },
  anrRate: { label: 'Not responding', perceived: 'userPerceivedAnrRate', limit: 0.0047 },
} as const
export type Metric = keyof typeof vitals
export const splits = {
  versionCode: 'App version', apiLevel: 'Android version', deviceModel: 'Device', countryCode: 'Country',
} as const
export type Split = keyof typeof splits

interface Day {
  year: number
  month: number
  day: number
}
interface PlayRow {
  startTime: Day
  dimensions?: { dimension: string; stringValue?: string; int64Value?: string; valueLabel?: string }[]
  metrics?: { metric: string; decimalValue?: { value: string } }[]
}
type Freshness = { freshnessInfo?: { freshnesses?: { aggregationPeriod: string; latestEndTime: Day }[] } }
type PlayRows = { rows?: PlayRow[]; nextPageToken?: string }
export interface DailyRate {
  day: string
  /** Everything that went wrong, in the background too. */
  rate: number | null
  /** What someone using the app saw: the one Play judges. */
  perceived: number | null
  /** The 28-day average of `perceived`. */
  average: number | null
  users: number | null
}
export interface SplitRate { key: string; name: string; rate: number; users: number }

const packageName = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/i

function iso(day: Day) {
  return new Date(Date.UTC(day.year, day.month - 1, day.day)).toISOString().slice(0, 10)
}

function decimal(row: PlayRow, metric: string) {
  const text = row.metrics?.find((field) => field.metric === metric)?.decimalValue?.value
  if (!text?.trim()) return null
  const value = Number(text)
  return Number.isFinite(value) && value >= 0 ? value : null
}

const share = (value: number | null) => value !== null && value <= 1 ? value : null

/** The most recent complete reporting days. End times are exclusive. Empty when Play has no daily data. */
async function playRows(account: string, app: PlayApp, metric: Metric, days: number, body: Record<string, unknown>, request: Request) {
  if (!packageName.test(app.packageName)) throw new Error('Unexpected Play package ID.')
  const path = '/v1beta1/apps/' + app.packageName + '/' + metric + 'MetricSet'
  const source = await request<Freshness>('play', path, { expectedAccount: account })
  const endTime = source.freshnessInfo?.freshnesses?.find(row => row.aggregationPeriod === 'DAILY')?.latestEndTime
  if (!endTime) return []
  const start = new Date(Date.UTC(endTime.year, endTime.month - 1, endTime.day - days))
  const startTime = { ...endTime, year: start.getUTCFullYear(), month: start.getUTCMonth() + 1, day: start.getUTCDate() }
  const rows: PlayRow[] = []
  let pageToken: string | undefined
  for (let page = 0; page < 10; page++) {
    const result: PlayRows = await request<PlayRows>('play', path + ':query', {
      method: 'POST', expectedAccount: account,
      body: { timelineSpec: { aggregationPeriod: 'DAILY', startTime, endTime }, pageSize: 5000, ...body, ...(pageToken && { pageToken }) },
    })
    rows.push(...result.rows ?? [])
    if (!result.nextPageToken || result.nextPageToken === pageToken) break
    pageToken = result.nextPageToken
  }
  return rows
}

export async function playRates(account: string, app: PlayApp, metric: Metric, days = 28, request: Request = onlineRequest) {
  const { perceived } = vitals[metric]
  const rows = await playRows(account, app, metric, days, {
    metrics: [metric, perceived, perceived + '28dUserWeighted', 'distinctUsers'],
  }, request)
  return rows.map((row): DailyRate => ({
    day: iso(row.startTime), rate: share(decimal(row, metric)), perceived: share(decimal(row, perceived)),
    average: share(decimal(row, perceived + '28dUserWeighted')), users: decimal(row, 'distinctUsers'),
  })).filter((row) => row.rate !== null || row.perceived !== null).sort((a, b) => a.day.localeCompare(b.day))
}

/** The user-perceived rate for each version, device or country, weighted by its daily users. */
export async function playSplit(account: string, app: PlayApp, metric: Metric, split: Split, days = 28, request: Request = onlineRequest) {
  const { perceived } = vitals[metric]
  const rows = await playRows(account, app, metric, days, { metrics: [perceived, 'distinctUsers'], dimensions: [split] }, request)
  const groups = new Map<string, { name: string; hit: number; users: number }>()
  for (const row of rows) {
    const field = row.dimensions?.find((item) => item.dimension === split)
    const key = field?.stringValue ?? field?.int64Value
    const rate = share(decimal(row, perceived))
    const users = decimal(row, 'distinctUsers')
    if (key === undefined || rate === null || !users) continue
    const group = groups.get(key) ?? { name: field?.valueLabel || key, hit: 0, users: 0 }
    group.hit += rate * users
    group.users += users
    groups.set(key, group)
  }
  return [...groups].map(([key, { name, hit, users }]): SplitRate => ({ key, name, rate: hit / users, users }))
    .sort((a, b) => b.rate * b.users - a.rate * a.users)
}
