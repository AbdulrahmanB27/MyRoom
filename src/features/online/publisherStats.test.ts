import { describe, expect, it, vi } from 'vitest'
import { creatorGames, gameIdentifier, playApps, playRates, publicGame } from './publisherStats'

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
        { startTime: { ...end, day: 2 }, metrics: [{ metric: 'crashRate', decimalValue: { value: '0' } }] },
        { startTime: end, metrics: [] },
        { startTime: { ...end, day: 1 }, metrics: [{ metric: 'crashRate', decimalValue: { value: '0.0123' } }] },
      ] })
    expect(await playRates('dev', app, 'crashRate', request)).toEqual([
      { day: '2026-01-01', rate: 0.0123 }, { day: '2026-01-02', rate: 0 },
    ])
    expect(request.mock.calls[1]).toEqual(['play', '/v1beta1/apps/dev.sample.test/crashRateMetricSet:query', {
      expectedAccount: 'dev', method: 'POST', body: {
        timelineSpec: { aggregationPeriod: 'DAILY', startTime: { ...end, year: 2025, month: 12, day: 27 }, endTime: end },
        metrics: ['crashRate'],
      },
    }])
  })

  it('skips unavailable data and rejects invalid package names', async () => {
    const request = vi.fn().mockResolvedValue({})
    expect(await playRates('dev', app, 'anrRate', request)).toEqual([])
    await expect(playRates('dev', { ...app, packageName: '../test' }, 'anrRate', request)).rejects.toThrow()
    expect(request).toHaveBeenCalledTimes(1)
  })
})
