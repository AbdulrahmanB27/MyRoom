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
}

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

type Metric = 'crashRate' | 'anrRate'
interface Day {
  year: number
  month: number
  day: number
}
type Freshness = { freshnessInfo?: { freshnesses?: { aggregationPeriod: string; latestEndTime: Day }[] } }
type PlayRows = { rows?: { startTime: Day; metrics?: { metric: string; decimalValue?: { value: string } }[] }[] }
export interface DailyRate { day: string; rate: number }

function iso(day: Day) {
  return new Date(Date.UTC(day.year, day.month - 1, day.day)).toISOString().slice(0, 10)
}

/** Request the most recent seven complete reporting days. End times are exclusive. */
export async function playRates(account: string, app: PlayApp, metric: Metric, request: Request = onlineRequest) {
  if (!/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/i.test(app.packageName)) throw new Error('Unexpected Play package ID.')
  const path = '/v1beta1/apps/' + app.packageName + '/' + metric + 'MetricSet'
  const source = await request<Freshness>('play', path, { expectedAccount: account })
  const endTime = source.freshnessInfo?.freshnesses?.find(row => row.aggregationPeriod === 'DAILY')?.latestEndTime
  if (!endTime) return []
  const start = new Date(Date.UTC(endTime.year, endTime.month - 1, endTime.day - 7))
  const startTime = { ...endTime, year: start.getUTCFullYear(), month: start.getUTCMonth() + 1, day: start.getUTCDate() }
  const result = await request<PlayRows>('play', path + ':query', {
    method: 'POST', expectedAccount: account,
    body: { timelineSpec: { aggregationPeriod: 'DAILY', startTime, endTime }, metrics: [metric] },
  })
  const days: DailyRate[] = []
  for (const row of result.rows ?? []) {
    const value = row.metrics?.find(field => field.metric === metric)?.decimalValue?.value
    if (!value?.trim()) continue
    const rate = Number(value)
    if (Number.isFinite(rate) && rate >= 0 && rate <= 1) days.push({ day: iso(row.startTime), rate })
  }
  return days.sort((a, b) => a.day.localeCompare(b.day))
}
