import { localDay } from '@/design/charts/periods'
import { addDays, todayKey } from '@/core/utils/dates'
import { onlineRequest } from './client'

export type Read = <T>(path: string) => Promise<T>
export type VideoKind = 'archive' | 'highlight' | 'upload'
interface Page<T> { data: T[]; total?: number; points?: number; pagination?: { cursor?: string } }

export interface Video {
  id: string
  title: string
  kind: VideoKind
  views: number
  day: string
  /** Local hour it started, 0–23. */
  hour: number
  minutes: number
}
export interface Clip { id: string; title: string; creator: string; views: number; day: string; seconds: number }
export interface Slot { id: string; title: string; start: string; category: string }
export interface Audience {
  /** New followers by day. Twitch lists only people who still follow, so nobody who left is counted. */
  days: Record<string, number>
  /** The first day `days` covers in full; empty when it covers the channel's whole life. */
  since: string
}
export interface Subscriptions {
  total: number
  points: number
  tiers: { tier: string; count: number }[]
  gifted: number
  /** How many subscriptions the split was counted from. */
  counted: number
}
export interface TwitchReport {
  id: string
  login: string
  name: string
  joined: string
  followers: number | null
  live?: { viewers: number; game: string; title: string; startedAt: string }
  category: string
  title: string
  tags: string[]
  videos: Video[] | null
  schedule: Slot[]
  /** Only for the signed-in channel; null when Twitch wouldn't say. */
  audience?: Audience | null
  subscriptions?: Subscriptions | null
}

const MAX_PAGES = 10
const query = (path: string, params: Record<string, string>) => path + '?' + new URLSearchParams(params)
const count = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null

/** '1h2m3s' in minutes. */
export function videoMinutes(duration: string) {
  const [, h, m, s] = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(duration) ?? []
  return Number(h ?? 0) * 60 + Number(m ?? 0) + Number(s ?? 0) / 60
}

async function pages<T>(read: Read, path: string, params: Record<string, string>, more: (page: Page<T>) => boolean = () => true) {
  const rows: T[] = []
  let cursor = ''
  let first: Page<T> | undefined
  for (let i = 0; i < MAX_PAGES; i++) {
    const page = await read<Page<T>>(query(path, { ...params, first: '100', ...(cursor && { after: cursor }) }))
    first ??= page
    rows.push(...page.data)
    const next = page.pagination?.cursor
    if (!next || next === cursor || !page.data.length) return { rows, first, complete: true }
    if (!more(page)) break
    cursor = next
  }
  return { rows, first: first!, complete: false }
}

async function videos(read: Read, id: string): Promise<Video[]> {
  const kinds: VideoKind[] = ['archive', 'highlight', 'upload']
  const lists = await Promise.all(kinds.map(async (kind) => {
    const page = await read<Page<{ id: string; title: string; view_count: number; created_at: string; duration: string }>>(
      query('/helix/videos', { user_id: id, type: kind, first: '100' }))
    return page.data.map((row): Video => ({
      id: row.id, title: row.title, kind, views: row.view_count, day: localDay(row.created_at),
      hour: new Date(row.created_at).getHours(), minutes: videoMinutes(row.duration),
    }))
  }))
  return lists.flat().sort((a, b) => b.day.localeCompare(a.day))
}

/** Followers come newest first: stop once past half a year, which is as far back as the charts go. */
async function audience(read: Read, id: string, today: string): Promise<Audience | null> {
  const horizon = addDays(today, -180)
  const { rows, first, complete } = await pages<{ followed_at: string }>(read, '/helix/channels/followers', { broadcaster_id: id },
    (page) => localDay(page.data[page.data.length - 1].followed_at) >= horizon)
  // Without the permission Twitch answers with the total and an empty list.
  if (!rows.length && first.total) return null
  const days: Record<string, number> = {}
  for (const { followed_at } of rows) days[localDay(followed_at)] = (days[localDay(followed_at)] ?? 0) + 1
  // The oldest day reached may have been cut short by the page.
  return { days, since: complete ? '' : addDays(localDay(rows[rows.length - 1].followed_at), 1) }
}

async function subscriptions(read: Read, id: string): Promise<Subscriptions> {
  const { rows, first } = await pages<{ tier: string; is_gift: boolean }>(read, '/helix/subscriptions', { broadcaster_id: id })
  const tiers = ['1000', '2000', '3000'].map((tier) => ({
    tier: 'Tier ' + tier[0], count: rows.filter((row) => row.tier === tier).length,
  }))
  return {
    total: first.total ?? rows.length, points: first.points ?? 0, tiers,
    gifted: rows.filter((row) => row.is_gift).length, counted: rows.length,
  }
}

export const twitchReader = (account: string): Read => (path) => onlineRequest('twitch', path, { expectedAccount: account })

export function twitchLogin(input: string) {
  const login = input.trim().replace(/^(?:https?:\/\/)?(?:www\.)?twitch\.tv\//i, '').replace(/^@/, '').replace(/\/$/, '')
  if (!/^[a-z0-9_]{1,25}$/i.test(login)) throw new Error('Enter a Twitch login name, such as the name after twitch.tv/.')
  return login.toLowerCase()
}

/** No login is the signed-in channel. Only then are follower dates and subscriptions asked for. */
export async function twitchReport(input: string, read: Read, today = todayKey()): Promise<TwitchReport> {
  const login = input && twitchLogin(input)
  const users = await read<Page<{ id: string; display_name: string; login: string; created_at?: string }>>(
    login ? query('/helix/users', { login }) : '/helix/users')
  const user = users.data[0]
  if (!user) throw new Error('No matching Twitch channel. Check the login name.')
  const { id } = user
  const optional = <T>(value: Promise<T>) => value.catch(() => null)
  const [followers, streams, channel, recorded, schedule, people, subs] = await Promise.all([
    optional(read<Page<unknown>>(query('/helix/channels/followers', { broadcaster_id: id, first: '1' }))),
    optional(read<Page<{ viewer_count: number; game_name: string; title: string; started_at: string }>>(query('/helix/streams', { user_id: id }))),
    optional(read<Page<{ game_name: string; title: string; tags?: string[] }>>(query('/helix/channels', { broadcaster_id: id }))),
    optional(videos(read, id)),
    // 404 when the channel has no schedule.
    optional(read<{ data: { segments: { id: string; title: string; start_time: string; canceled_until: string | null; category: { name: string } | null }[] | null } }>(
      query('/helix/schedule', { broadcaster_id: id, first: '10' }))),
    login ? undefined : optional(audience(read, id, today)),
    login ? undefined : optional(subscriptions(read, id)),
  ])
  const live = streams?.data[0]
  const about = channel?.data[0]
  return {
    id, login: user.login, name: user.display_name, joined: user.created_at ? localDay(user.created_at) : '',
    followers: count(followers?.total),
    live: live && { viewers: live.viewer_count, game: live.game_name, title: live.title, startedAt: live.started_at },
    category: about?.game_name ?? '', title: about?.title ?? '', tags: about?.tags ?? [],
    videos: recorded,
    schedule: (schedule?.data.segments ?? []).filter((slot) => !slot.canceled_until)
      .map((slot) => ({ id: slot.id, title: slot.title, start: slot.start_time, category: slot.category?.name ?? '' })),
    audience: people,
    subscriptions: subs,
  }
}

/** The most watched clips made in the last `days`, or ever with 0. */
export async function twitchClips(id: string, days: number, read: Read, now = new Date()): Promise<Clip[]> {
  const window: Record<string, string> = days ? {
    started_at: new Date(now.getTime() - days * 86_400_000).toISOString(), ended_at: now.toISOString(),
  } : {}
  const page = await read<Page<{ id: string; title: string; creator_name: string; view_count: number; created_at: string; duration: number }>>(
    query('/helix/clips', { broadcaster_id: id, first: '100', ...window }))
  return page.data.map((row) => ({
    id: row.id, title: row.title, creator: row.creator_name, views: row.view_count, day: localDay(row.created_at), seconds: row.duration,
  }))
}
