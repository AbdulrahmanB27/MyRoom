import { describe, expect, it } from 'vitest'
import { twitchClips, twitchLogin, twitchReport, videoMinutes } from './twitchStats'
import { reportPeriod, youtubeAnalytics, youtubeChannel, youtubeHandle } from './youtubeStats'

function reader(answer: (path: string, params: URLSearchParams) => unknown) {
  const paths: string[] = []
  async function read<T>(url: string) {
    paths.push(url)
    const [path, query] = url.split('?')
    const data = answer(path, new URLSearchParams(query))
    if (!data) throw new Error('unavailable')
    return data as T
  }
  return { paths, read }
}

const noon = (day: string) => new Date(day + 'T12:00:00').toISOString()
const user = { data: [{ id: '5', login: 'studio', display_name: 'Studio', created_at: noon('2020-02-03') }] }

describe('Twitch', () => {
  it('never asks for follower dates or subscriptions when looking up a channel', async () => {
    const { paths, read } = reader((path) => path === '/helix/users' ? user : path === '/helix/channels/followers' && { total: 367, data: [] })
    const report = await twitchReport('https://www.twitch.tv/Studio', read)
    expect(report).toMatchObject({ name: 'Studio', followers: 367, videos: null, schedule: [], joined: '2020-02-03' })
    expect(report.audience).toBeUndefined()
    expect(report.subscriptions).toBeUndefined()
    expect(paths[0]).toBe('/helix/users?login=studio')
    expect(paths.filter((path) => path.includes('followers'))).toEqual(['/helix/channels/followers?broadcaster_id=5&first=1'])
    expect(paths.some((path) => path.includes('subscriptions'))).toBe(false)
  })

  it('pages through its own followers and subscribers', async () => {
    const { read } = reader((path, params) => {
      if (path === '/helix/users') return user
      if (path === '/helix/subscriptions') return { total: 3, points: 8, pagination: {}, data: [{ tier: '1000', is_gift: true }, { tier: '1000', is_gift: false }, { tier: '3000', is_gift: false }] }
      if (path !== '/helix/channels/followers') return
      if (params.get('first') === '1') return { total: 3 }
      return params.get('after') ? { total: 3, data: [{ followed_at: noon('2026-05-01') }], pagination: {} }
        : { total: 3, data: [{ followed_at: noon('2026-05-09') }, { followed_at: noon('2026-05-09') }], pagination: { cursor: 'next' } }
    })
    const report = await twitchReport('', read, '2026-05-10')
    expect(report.audience).toEqual({ days: { '2026-05-09': 2, '2026-05-01': 1 }, since: '' })
    expect(report.subscriptions).toEqual({
      total: 3, points: 8, gifted: 1, counted: 3, tiers: [{ tier: 'Tier 1', count: 2 }, { tier: 'Tier 2', count: 0 }, { tier: 'Tier 3', count: 1 }],
    })
  })

  it('stops half a year back and says from when the days are complete', async () => {
    const { paths, read } = reader((path, params) => path === '/helix/users' ? user : path === '/helix/channels/followers'
      && (params.get('first') === '1' ? { total: 900 } : { total: 900, data: [{ followed_at: noon('2025-01-01') }], pagination: { cursor: 'more' } }))
    const { audience } = await twitchReport('', read, '2026-05-10')
    expect(audience?.since).toBe('2025-01-02')
    expect(paths.filter((path) => path.includes('first=100&') || path.endsWith('first=100')).filter((path) => path.includes('followers'))).toHaveLength(1)
  })

  it('does not mistake a missing permission for a day without followers', async () => {
    const { read } = reader((path) => path === '/helix/users' ? user : path === '/helix/channels/followers' && { total: 40, data: [] })
    expect((await twitchReport('', read)).audience).toBeNull()
  })

  it('reads durations, logins and clip windows', async () => {
    expect(videoMinutes('3h8m33s')).toBeCloseTo(188.55)
    expect(videoMinutes('45s')).toBe(0.75)
    expect(videoMinutes('soon')).toBe(0)
    expect(() => twitchLogin('two words')).toThrow()
    const { paths, read } = reader(() => ({ data: [] }))
    await twitchClips('5', 7, read, new Date('2026-05-10T00:00:00Z'))
    await twitchClips('5', 0, read)
    expect(paths).toEqual([
      '/helix/clips?broadcaster_id=5&first=100&started_at=2026-05-03T00%3A00%3A00.000Z&ended_at=2026-05-10T00%3A00%3A00.000Z',
      '/helix/clips?broadcaster_id=5&first=100',
    ])
  })
})

describe('YouTube', () => {
  const channel = { items: [{
    id: 'UC1234567890123456789012', snippet: { title: 'Studio' },
    statistics: { viewCount: '31415926535', videoCount: '18', subscriberCount: '42', hiddenSubscriberCount: true },
    contentDetails: { relatedPlaylists: { uploads: 'UU1' } },
  }] }

  it('looks up a handle or ID with public requests only', async () => {
    const { paths, read } = reader((path) => path === '/youtube/v3/channels' ? channel
      : path === '/youtube/v3/playlistItems' ? { items: [{ contentDetails: { videoId: 'a' } }] }
        : path === '/youtube/v3/videos' && { items: [{ id: 'a', snippet: { title: 'One', publishedAt: noon('2026-04-02') }, statistics: { viewCount: '9' } }] })
    const found = await youtubeChannel(' @studio ', read)
    expect(found).toMatchObject({ subscribers: null, videos: 18, views: 31415926535, uploads: [{ title: 'One', day: '2026-04-02', views: 9, likes: null, comments: null }] })
    await youtubeChannel('UC1234567890123456789012', read)
    expect(paths[0]).toContain('forHandle=studio')
    expect(paths[3]).toContain('id=UC1234567890123456789012')
    expect(paths.some((path) => path.includes('/v2/') || path.includes('mine'))).toBe(false)
    expect(() => youtubeHandle('https://example.com/a?b')).toThrow()
  })

  it('counts complete Pacific days across daylight saving time', () => {
    expect(reportPeriod(28, new Date('2026-03-09T06:30:00Z'))).toEqual({ from: '2026-02-08', to: '2026-03-07', before: '2026-01-11' })
  })

  it('splits the periods by column name and survives a missing breakdown', async () => {
    const { read } = reader((path, params) => {
      if (path !== '/v2/reports') return
      if (params.get('dimensions') === 'day') {
        return { columnHeaders: [{ name: 'views' }, { name: 'day' }], rows: [[4, '2026-02-23'], [5, '2026-02-28'], [6, '2026-03-01'], [7, '2026-03-02'], [11, '2026-03-07']] }
      }
      if (params.get('dimensions') === 'deviceType') {
        return { columnHeaders: [{ name: 'deviceType' }, { name: 'views' }, { name: 'estimatedMinutesWatched' }], rows: [['TV', 2, 9], ['MOBILE', 8, 4]] }
      }
      if (params.get('dimensions') === 'video') return { columnHeaders: [{ name: 'video' }, { name: 'views' }], rows: [['x', 3]] }
    })
    const report = await youtubeAnalytics(7, read, new Date('2026-03-09T20:00:00Z'))
    expect(report).toMatchObject({ from: '2026-03-02', to: '2026-03-08', traffic: null, ages: null })
    expect(report.days.map((day) => day.views)).toEqual([7, 11])
    expect(report.previous.map((day) => day.views)).toEqual([4, 5])
    expect(report.devices?.map((row) => row.key)).toEqual(['MOBILE', 'TV'])
    expect(report.videos?.[0].title).toBe('Video x')
  })
})
