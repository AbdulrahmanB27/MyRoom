import { onlineRequest } from './client'

export type Creator = 'twitch' | 'youtube'
type Read = <T>(provider: Creator, path: string) => Promise<T>
export interface CreatorReport {
  name: string
  detail: string
  stats: [string, number | null][]
  breakdown?: { heading: string; rows: { label: string; views: number }[] }
  note?: string
}

function count(value: unknown): number | null {
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value)
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function query(path: string, params: Record<string, string>) {
  return path + '?' + new URLSearchParams(params)
}

/** Only an empty query can select the owner's analytics. Public searches never request private metrics. */
async function twitch(login: string, read: Read): Promise<CreatorReport> {
  if (login && !/^[a-z0-9_]{1,25}$/i.test(login)) throw new Error('Enter a Twitch login name, such as the name after twitch.tv/.')
  const users = await read<{ data: { id: string; display_name: string; login: string }[] }>(
    'twitch', login ? query('/helix/users', { login }) : '/helix/users',
  )
  const channel = users.data[0]
  if (!channel) throw new Error('No matching Twitch channel. Check the login name.')
  const { id } = channel
  const [followers, streams, videos, subscribers] = await Promise.all([
    read<{ total: number }>('twitch', query('/helix/channels/followers', { broadcaster_id: id, first: '1' })).catch(() => null),
    read<{ data: { viewer_count: number; game_name: string }[] }>('twitch', query('/helix/streams', { user_id: id })),
    read<{ data: { title: string; view_count: number }[] }>('twitch', query('/helix/videos', { user_id: id, type: 'archive', first: '5' })).catch(() => null),
    login ? null : read<{ total: number; points: number }>('twitch', query('/helix/subscriptions', { broadcaster_id: id, first: '1' })).catch(() => null),
  ])
  const live = streams.data[0]
  const stats: CreatorReport['stats'] = [['Followers', count(followers?.total)], ['Live viewers', live ? count(live.viewer_count) : 0]]
  if (subscribers) stats.push(['Subscribers', count(subscribers.total)], ['Subscriber points', count(subscribers.points)])
  return {
    name: channel.display_name,
    detail: [live ? 'Live' : 'Offline', live?.game_name, '@' + channel.login].filter(Boolean).join(' · '),
    stats,
    breakdown: videos?.data.length ? {
      heading: 'Recent broadcasts',
      rows: videos.data.map(v => ({ label: v.title, views: v.view_count })),
    } : undefined,
    note: !login && !subscribers ? 'Subscription data is unavailable. Check channel eligibility and the subscription permission.' : undefined,
  }
}

interface Channel {
  snippet: { title: string; customUrl?: string }
  statistics: { viewCount: string; subscriberCount?: string; hiddenSubscriberCount?: boolean; videoCount: string }
}

interface Analytics {
  columnHeaders: { name: string }[]
  rows?: (number | string)[][]
}

/** YouTube reporting days follow Pacific time. Ask for 28 complete days. The latest may be delayed. */
function period(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Los_Angeles',
  }).formatToParts(now)
  const part = (key: string) => Number(parts.find(value => value.type === key)?.value)
  const before = (n: number) => new Date(Date.UTC(part('year'), part('month') - 1, part('day') - n)).toISOString().slice(0, 10)
  return { startDate: before(28), endDate: before(1) }
}

async function youtube(handle: string, read: Read, now: Date): Promise<CreatorReport> {
  if (handle && (handle.length > 100 || /[\s/?#&]/.test(handle))) throw new Error('Enter a YouTube handle or channel ID.')
  const filter: Record<string, string> = !handle ? { mine: 'true' } : /^UC[\w-]{22}$/.test(handle) ? { id: handle } : { forHandle: handle }
  const found = await read<{ items?: Channel[] }>('youtube', query('/youtube/v3/channels', { part: 'snippet,statistics', ...filter }))
  const item = found.items?.[0]
  if (!item) throw new Error('No matching YouTube channel. Check the handle or channel ID.')
  const info = item.statistics
  const report: CreatorReport = {
    name: item.snippet.title,
    detail: item.snippet.customUrl || 'YouTube channel',
    stats: [['Subscribers', info.hiddenSubscriberCount ? null : count(info.subscriberCount)], ['Public videos', count(info.videoCount)], ['Channel views', count(info.viewCount)]],
  }
  if (handle) return report
  const result = await read<Analytics>('youtube', query('/v2/reports', {
    ids: 'channel==MINE', ...period(now), metrics: 'views,estimatedMinutesWatched,subscribersGained,subscribersLost',
    dimensions: 'day', sort: 'day',
  })).catch(() => null)
  if (!result?.rows?.length) {
    report.note = result ? 'No creator report has been returned for this period yet.' : 'Creator report unavailable. Check YouTube Analytics access for this channel.'
    return report
  }
  const { rows, columnHeaders } = result
  const column = (name: string) => columnHeaders.findIndex(header => header.name === name)
  const total = (name: string) => rows.reduce((sum, row) => sum + Number(row[column(name)]), 0)
  report.stats.push(
    ['Views · 28 days', count(total('views'))],
    ['Watch minutes · 28 days', count(total('estimatedMinutesWatched'))],
    ['Net subscribers · 28 days', count(total('subscribersGained') - total('subscribersLost'))],
  )
  report.breakdown = {
    heading: 'Daily views',
    rows: rows.map(row => ({ label: String(row[column('day')]), views: Number(row[column('views')]) })),
  }
  report.note = '28 days requested. Latest available day ' + report.breakdown.rows.at(-1)?.label + '.'
  return report
}

export function creatorStats(provider: Creator, search = '', read: Read = onlineRequest, now = new Date()) {
  const text = search.trim()
  const handle = text.replace(/^@/, '')
  if (text && !handle) throw new Error('Enter a channel name after @.')
  return provider === 'youtube' ? youtube(handle, read, now) : twitch(handle, read)
}
