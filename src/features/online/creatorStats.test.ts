import { describe, expect, it, vi } from 'vitest'
import { creatorStats } from './creatorStats'

function fixtures(values: Record<string, unknown>) {
  const paths: string[] = []
  async function read<T>(provider: string, path: string) {
    paths.push(path)
    const data = values[path.split('?')[0]]
    if (!data) throw new Error(provider + ' access unavailable')
    return data as T
  }
  return { paths, read }
}

const channels = { items: [{ snippet: { title: 'Studio' }, statistics: {
  viewCount: '31415926535', videoCount: '18', subscriberCount: '42', hiddenSubscriberCount: true,
} }] }
const broadcasters = {
  '/helix/users': { data: [{ login: 'studio', display_name: 'Studio', id: '5' }] },
  '/helix/channels/followers': { total: 367 },
  '/helix/streams': { data: [{ viewer_count: 500, game_name: 'Art' }] },
  '/helix/videos': { data: [{ title: 'Sketchbook', view_count: 265 }] },
}

describe('Channel lookup and private analytics', () => {
  it('never asks for private reports when looking up handles or IDs', async () => {
    const { paths, read } = fixtures({ '/youtube/v3/channels': channels })
    const report = await creatorStats('youtube', ' @studio ', read)
    expect(report.stats).toEqual([['Subscribers', null], ['Public videos', 18], ['Channel views', 31415926535]])
    await creatorStats('youtube', 'UC1234567890123456789012', read)
    expect(paths).toEqual([
      '/youtube/v3/channels?part=snippet%2Cstatistics&forHandle=studio',
      '/youtube/v3/channels?part=snippet%2Cstatistics&id=UC1234567890123456789012',
    ])
  })

  it('totals metrics by header for 28 complete Pacific days across daylight saving time', async () => {
    const { paths, read } = fixtures({
      '/youtube/v3/channels': channels,
      '/v2/reports': {
        columnHeaders: ['day', 'subscribersLost', 'views', 'subscribersGained', 'estimatedMinutesWatched'].map(name => ({ name })),
        rows: [['2026-03-09', 5, 99, 2, 123], ['2026-03-10', 1, 1, 0, 3]],
      },
    })
    const report = await creatorStats('youtube', '', read, new Date('2026-03-12T01:00:00Z'))
    expect(paths[0]).toContain('mine=true')
    expect(paths[1]).toContain('startDate=2026-02-11&endDate=2026-03-10')
    expect(report.stats.slice(3).map(pair => pair[1])).toEqual([100, 126, -4])
    expect(report.breakdown?.rows[0]).toEqual({ label: '2026-03-09', views: 99 })
  })

  it('keeps public results when private metrics are unavailable', async () => {
    const youtube = await creatorStats('youtube', '', fixtures({ '/youtube/v3/channels': channels }).read)
    const twitch = await creatorStats('twitch', '', fixtures(broadcasters).read)
    expect(youtube.note).toMatch(/unavailable/)
    expect(twitch.note).toMatch(/unavailable/)
    expect(twitch.stats).toEqual([['Followers', 367], ['Live viewers', 500]])
  })

  it('loads broadcaster subscriptions and points only for the owner', async () => {
    const { paths, read } = fixtures({ ...broadcasters, '/helix/subscriptions': { total: 42, points: 77 } })
    const channel = await creatorStats('twitch', '@Studio', read)
    expect(paths[0]).toBe('/helix/users?login=Studio')
    expect(paths.some(path => path.includes('subscriptions'))).toBe(false)
    expect(channel.breakdown?.rows).toEqual([{ label: 'Sketchbook', views: 265 }])
    const owner = await creatorStats('twitch', '', read)
    expect(owner.stats.slice(2)).toEqual([['Subscribers', 42], ['Subscriber points', 77]])
    expect(paths).toContain('/helix/subscriptions?broadcaster_id=5&first=1')
  })

  it('rejects invalid searches before any request, including empty @', async () => {
    const read = vi.fn()
    expect(() => creatorStats('youtube', '@', read)).toThrow()
    await expect(creatorStats('twitch', 'a?b=2', read)).rejects.toThrow()
    await expect(creatorStats('youtube', 'https://example.org/', read)).rejects.toThrow()
    expect(read).not.toHaveBeenCalled()
  })
})
