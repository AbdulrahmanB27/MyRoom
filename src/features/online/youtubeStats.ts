import { addDays, dateKey } from '@/core/utils/dates'
import { onlineRequest } from './client'

export type Read = <T>(path: string) => Promise<T>
export interface Upload { id: string; title: string; day: string; views: number; likes: number | null; comments: number | null }

/** View-weighted likes per 100 views. A hidden like count has no known rate. */
export function uploadLikeRate(uploads: Pick<Upload, 'views' | 'likes'>[]) {
  let likes = 0
  let views = 0
  let included = 0
  for (const upload of uploads) {
    if (upload.likes === null || upload.views <= 0) continue
    likes += upload.likes
    views += upload.views
    included++
  }
  return { rate: views ? likes / views * 100 : null, included, views }
}

export interface Channel {
  id: string
  name: string
  handle: string
  since: string
  /** Null when the channel hides it. */
  subscribers: number | null
  videos: number
  views: number
  /** The latest uploads, newest first; null when they couldn't be read. */
  uploads: Upload[] | null
}

export const dailyMetrics = ['views', 'estimatedMinutesWatched', 'likes', 'comments', 'shares', 'subscribersGained', 'subscribersLost'] as const
export type DailyMetric = (typeof dailyMetrics)[number]
export type Day = { day: string } & Record<DailyMetric, number>
export interface Share { key: string; views: number; minutes: number }
export interface TopVideo extends Share { title: string; likes: number; subscribers: number }
export interface Analytics {
  from: string
  to: string
  days: Day[]
  /** The days just before, as many as have been reported of this period. */
  previous: Day[]
  videos: TopVideo[] | null
  traffic: Share[] | null
  countries: Share[] | null
  devices: Share[] | null
  /** Share of signed-in viewers, 0–100. */
  ages: { group: string; gender: string; percent: number }[] | null
}

const query = (path: string, params: Record<string, string>) => path + '?' + new URLSearchParams(params)
const count = (value: unknown) => typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : typeof value === 'number' ? value : null

export const youtubeReader = (account: string): Read => (path) => onlineRequest('youtube', path, { expectedAccount: account })

export function youtubeHandle(input: string) {
  const text = input.trim().replace(/^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/(?:channel\/)?/i, '').replace(/\/$/, '')
  const handle = text.replace(/^@/, '')
  if (!handle || handle.length > 100 || /[\s/?#&:]/.test(handle)) throw new Error('Enter a YouTube handle or channel ID.')
  return handle
}

interface RawChannel {
  id: string
  snippet: { title: string; customUrl?: string; publishedAt?: string }
  statistics: { viewCount: string; subscriberCount?: string; hiddenSubscriberCount?: boolean; videoCount: string }
  contentDetails?: { relatedPlaylists?: { uploads?: string } }
}

async function uploads(read: Read, playlistId: string): Promise<Upload[]> {
  const list = await read<{ items?: { contentDetails: { videoId: string } }[] }>(
    query('/youtube/v3/playlistItems', { part: 'contentDetails', playlistId, maxResults: '30' }))
  const ids = (list.items ?? []).map((item) => item.contentDetails.videoId)
  if (!ids.length) return []
  const found = await read<{ items?: { id: string; snippet: { title: string; publishedAt: string }; statistics: Record<string, string | undefined> }[] }>(
    query('/youtube/v3/videos', { part: 'snippet,statistics', id: ids.join(',') }))
  return (found.items ?? []).map(({ id, snippet, statistics }) => ({
    id, title: snippet.title, day: dateKey(new Date(snippet.publishedAt)), views: count(statistics.viewCount) ?? 0,
    likes: count(statistics.likeCount), comments: count(statistics.commentCount),
  })).sort((a, b) => b.day.localeCompare(a.day))
}

/** No handle is the signed-in channel. */
export async function youtubeChannel(input: string, read: Read): Promise<Channel> {
  const handle = input && youtubeHandle(input)
  const filter: Record<string, string> = !handle ? { mine: 'true' } : /^UC[\w-]{22}$/.test(handle) ? { id: handle } : { forHandle: handle }
  const found = await read<{ items?: RawChannel[] }>(query('/youtube/v3/channels', { part: 'snippet,statistics,contentDetails', ...filter }))
  const item = found.items?.[0]
  if (!item) throw new Error('No matching YouTube channel. Check the handle or channel ID.')
  const { snippet, statistics } = item
  const playlist = item.contentDetails?.relatedPlaylists?.uploads
  return {
    id: item.id, name: snippet.title, handle: snippet.customUrl ?? '',
    since: snippet.publishedAt ? dateKey(new Date(snippet.publishedAt)) : '',
    subscribers: statistics.hiddenSubscriberCount ? null : count(statistics.subscriberCount),
    videos: count(statistics.videoCount) ?? 0, views: count(statistics.viewCount) ?? 0,
    uploads: playlist ? await uploads(read, playlist).catch(() => null) : [],
  }
}

/** YouTube reporting days follow Pacific time. Only complete days are asked for; the latest may be delayed. */
export function reportPeriod(days: number, now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Los_Angeles',
  }).formatToParts(now)
  const part = (type: string) => parts.find((value) => value.type === type)!.value
  const today = [part('year'), part('month'), part('day')].join('-')
  const from = addDays(today, -days)
  return { from, to: addDays(today, -1), before: addDays(from, -days) }
}

type Cells = Record<string, string | number>

async function rows(read: Read, params: Record<string, string>): Promise<Cells[]> {
  const table = await read<{ columnHeaders: { name: string }[]; rows?: (string | number)[][] }>(
    query('/v2/reports', { ids: 'channel==MINE', ...params }))
  return (table.rows ?? []).map((row) => Object.fromEntries(table.columnHeaders.map(({ name }, i) => [name, row[i]])))
}

export async function youtubeAnalytics(days: number, read: Read, now = new Date()): Promise<Analytics> {
  const { from, to, before } = reportPeriod(days, now)
  const range = { startDate: from, endDate: to }
  const shares = (dimension: string) => rows(read, { ...range, dimensions: dimension, metrics: 'views,estimatedMinutesWatched' })
    .then((list) => list.map((row): Share => ({
      key: String(row[dimension]), views: Number(row.views), minutes: Number(row.estimatedMinutesWatched),
    })).sort((a, b) => b.views - a.views)).catch(() => null)

  async function topVideos(): Promise<TopVideo[]> {
    const top = await rows(read, {
      ...range, dimensions: 'video', metrics: 'views,estimatedMinutesWatched,likes,subscribersGained', sort: '-views', maxResults: '25',
    })
    if (!top.length) return []
    const named = await read<{ items?: { id: string; snippet: { title: string } }[] }>(
      query('/youtube/v3/videos', { part: 'snippet', id: top.map((row) => row.video).join(',') })).catch(() => null)
    const titles = new Map(named?.items?.map((item) => [item.id, item.snippet.title]))
    return top.map((row) => ({
      key: String(row.video), title: titles.get(String(row.video)) ?? 'Video ' + row.video, views: Number(row.views),
      minutes: Number(row.estimatedMinutesWatched), likes: Number(row.likes), subscribers: Number(row.subscribersGained),
    }))
  }

  const [daily, videos, traffic, countries, devices, ages] = await Promise.all([
    // Both periods in one report. This is the one that must answer.
    rows(read, { startDate: before, endDate: to, dimensions: 'day', metrics: dailyMetrics.join(','), sort: 'day' }),
    topVideos().catch(() => null),
    shares('insightTrafficSourceType'),
    shares('country'),
    shares('deviceType'),
    rows(read, { ...range, dimensions: 'ageGroup,gender', metrics: 'viewerPercentage' }).then((list) => list.map((row) => ({
      group: String(row.ageGroup).replace(/^age/, '').replace(/^65-$/, '65+'), gender: String(row.gender), percent: Number(row.viewerPercentage),
    }))).catch(() => null),
  ])
  const all = daily.map((row) => ({
    day: String(row.day), ...Object.fromEntries(dailyMetrics.map((metric) => [metric, Number(row[metric] ?? 0)])),
  }) as Day)
  const current = all.filter((row) => row.day >= from)
  // The latest day or two may not be in yet: a whole earlier period would make every change look like a drop.
  const until = current.length ? addDays(current[current.length - 1].day, -days) : ''
  return {
    from, to, days: current, previous: all.filter((row) => row.day < from && row.day <= until),
    videos, traffic, countries, devices, ages,
  }
}

const sources: Record<string, string> = {
  ADVERTISING: 'Ads', ANNOTATION: 'Annotations', CAMPAIGN_CARD: 'Campaign cards', END_SCREEN: 'End screens', EXT_URL: 'Other websites',
  HASHTAGS: 'Hashtag pages', LIVE_REDIRECT: 'Live redirects', NO_LINK_EMBEDDED: 'Embedded players', NO_LINK_OTHER: 'Direct or unknown',
  NOTIFICATION: 'Notifications', PLAYLIST: 'Playlists', PRODUCT_PAGE: 'Product pages', PROMOTED: 'YouTube promotions',
  RELATED_VIDEO: 'Suggested videos', SHORTS: 'Shorts feed', SOUND_PAGE: 'Sound pages', SUBSCRIBER: 'Home and subscriptions',
  YT_CHANNEL: 'Channel pages', YT_OTHER_PAGE: 'Other YouTube pages', YT_SEARCH: 'YouTube search', VIDEO_REMIXES: 'Remixes',
  DESKTOP: 'Computer', GAME_CONSOLE: 'Game console', MOBILE: 'Phone', TABLET: 'Tablet', TV: 'TV', UNKNOWN_PLATFORM: 'Unknown',
}

/** A code from a report in words. */
export function shareName(key: string) {
  return sources[key] ?? key.toLowerCase().replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase())
}

export function countryName(code: string) {
  try {
    return code === 'ZZ' ? 'Unknown' : new Intl.DisplayNames(undefined, { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}
