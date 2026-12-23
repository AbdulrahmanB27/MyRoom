import { describe, expect, it, vi } from 'vitest'
import { creatorGames, gameIdentifier, gameVotes, playApps, playRates, playSplit, publicGame, publicGames } from './publisherStats'

describe('Roblox creator and experience stats', () => {
  it('resolves a pasted game link without passing on query parameters or arbitrary URLs', async () => {
    const game = { id: 123, visits: 280, playing: 7 }
    const request = vi.fn().mockResolvedValueOnce({ universeId: 123 }).mockResolvedValueOnce({ data: [game] })
    expect(await publicGame('https://www.roblox.com/games/42/sunset?privateServerLinkCode=omit', request)).toEqual(game)
    expect(request.mock.calls).toEqual([
      ['roblox', '/universes/v1/places/42/universe'],
      ['roblox', '/v1/games?universeIds=123'],
    ])
    expect(gameIdentifier(' 123 ')).toEqual({ universe: '123' })
    expect(() => gameIdentifier('https://www.roblox.com.example.org/games/42')).toThrow()
    expect(() => gameIdentifier('0')).toThrow()
    expect(() => gameIdentifier('-3')).toThrow()
  })

  it('keeps signed-in reports scoped to the owner and follows cursors', async () => {
    const rows = [
      { id: 90, creator: { type: 'User', id: 23 } },
      { id: 91, creator: { type: 'Group', id: 23 } },
      { id: 92, creator: { type: 'User', id: 24 } },
    ]
    const request = vi.fn().mockResolvedValueOnce({ data: rows, nextPageCursor: 'second' }).mockResolvedValueOnce({ data: rows })
    expect(await creatorGames('23', 'a+b', request)).toEqual({ games: [rows[0]], next: 'second' })
    expect(request.mock.calls[0][1]).toContain('cursor=a%2Bb')
    expect(request.mock.calls[1][1]).toBe('/v1/games?universeIds=90')
    for (const call of request.mock.calls) expect(call[2]).toEqual({ expectedAccount: '23' })
  })

  it('reads followed games and votes a hundred at a time, without an account', async () => {
    const request = vi.fn(async (_provider: string, path: string) => ({
      data: path.includes('votes') ? [{ id: path.length > 60 ? 1 : 101, upVotes: 9, downVotes: 1 }] : [],
    })) as unknown as Parameters<typeof gameVotes>[1] & ReturnType<typeof vi.fn>
    const votes = await gameVotes(Array.from({ length: 101 }, (_, i) => i + 1), request)
    expect(votes.get(1)).toEqual({ up: 9, down: 1 })
    expect(votes.get(101)).toEqual({ up: 9, down: 1 })
    expect(request.mock.calls).toHaveLength(2)
    expect(request.mock.calls[1]).toEqual(['roblox', '/v1/games/votes?universeIds=101'])
    await publicGames(['7', 'x', '8'], request)
    expect(request.mock.calls[2]).toEqual(['roblox', '/v1/games?universeIds=7%2C8'])
    expect(await publicGames([], request)).toEqual([])
    expect(request.mock.calls).toHaveLength(3)
  })

  it('reports missing results instead of displaying the wrong game', async () => {
    await expect(publicGame('74', vi.fn().mockResolvedValue({ data: [{ id: 73 }] }))).rejects.toThrow(/No public/)
  })
})

describe('Play Console Vitals', () => {
  const app = { packageName: 'dev.sample.test', displayName: 'Sample' }
  it('loads the signed-in publisher’s apps and guards against paging loops', async () => {
    const request = vi.fn().mockResolvedValueOnce({ nextPageToken: 'a+b' }).mockResolvedValueOnce({ apps: [app] })
    expect(await playApps('test', request)).toEqual([app])
    expect(request.mock.calls[1][1]).toContain('pageToken=a%2Bb')
    await expect(playApps('test', vi.fn().mockResolvedValue({ nextPageToken: 'stuck' }))).rejects.toThrow(/complete app list/)
  })

  it('uses the most recent full Pacific reporting days and preserves a real zero', async () => {
    const end = { year: 2026, month: 1, day: 3, timeZone: { id: 'America/Los_Angeles' } }
    const request = vi.fn().mockResolvedValueOnce({ freshnessInfo: { freshnesses: [{ aggregationPeriod: 'DAILY', latestEndTime: end }] } })
      .mockResolvedValueOnce({ rows: [
        { startTime: { ...end, day: 2 }, metrics: [{ metric: 'crashRate', decimalValue: { value: '0' } }, { metric: 'distinctUsers', decimalValue: { value: '40' } }] },
        { startTime: end, metrics: [] },
        { startTime: { ...end, day: 1 }, metrics: [{ metric: 'crashRate', decimalValue: { value: '0.0123' } }] },
      ] })
    expect(await playRates('dev', app, 'crashRate', 7, request)).toEqual([
      { day: '2026-01-01', rate: 0.0123, perceived: null, average: null, users: null },
      { day: '2026-01-02', rate: 0, perceived: null, average: null, users: 40 },
    ])
    expect(request.mock.calls[1]).toEqual(['play', '/v1beta1/apps/dev.sample.test/crashRateMetricSet:query', {
      expectedAccount: 'dev', method: 'POST', body: {
        timelineSpec: { aggregationPeriod: 'DAILY', startTime: { ...end, year: 2025, month: 12, day: 27 }, endTime: end },
        metrics: ['crashRate', 'userPerceivedCrashRate', 'userPerceivedCrashRate28dUserWeighted', 'distinctUsers'], pageSize: 5000,
      },
    }])
  })

  it('weighs each version by its users across days and pages', async () => {
    const end = { year: 2026, month: 1, day: 3 }
    const row = (version: string, rate: string, users: string) => ({
      startTime: end, dimensions: [{ dimension: 'versionCode', int64Value: version }],
      metrics: [{ metric: 'userPerceivedAnrRate', decimalValue: { value: rate } }, { metric: 'distinctUsers', decimalValue: { value: users } }],
    })
    const request = vi.fn().mockResolvedValueOnce({ freshnessInfo: { freshnesses: [{ aggregationPeriod: 'DAILY', latestEndTime: end }] } })
      .mockResolvedValueOnce({ rows: [row('7', '0.1', '100'), row('8', '0.02', '1000')], nextPageToken: 'more' })
      .mockResolvedValueOnce({ rows: [row('7', '0', '300'), row('9', '0.5', '0')] })
    const rows = await playSplit('dev', app, 'anrRate', 'versionCode', 7, request)
    expect(rows.map(({ key, users }) => [key, users])).toEqual([['8', 1000], ['7', 400]])
    expect(rows[1].rate).toBeCloseTo(0.025)
    expect(request.mock.calls[2][2].body.pageToken).toBe('more')
  })

  it('skips unavailable data and rejects invalid package names', async () => {
    const request = vi.fn().mockResolvedValue({})
    expect(await playRates('dev', app, 'anrRate', 28, request)).toEqual([])
    await expect(playRates('dev', { ...app, packageName: '../test' }, 'anrRate', 28, request)).rejects.toThrow()
    expect(request).toHaveBeenCalledTimes(1)
  })
})
