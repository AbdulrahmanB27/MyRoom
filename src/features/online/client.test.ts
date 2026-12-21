import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCompanionAuth } from '@/core/storage/companionDetect'
import { onlineApi, onlineRequest, openWebStore } from './client'

vi.mock('@/core/storage/companionDetect', () => ({ getCompanionAuth: vi.fn() }))
const local = 'http://127.0.0.1:13180'
function setOrigin(origin: string) {
  vi.stubGlobal('window', { location: { origin } })
}
const request = vi.fn()
beforeEach(() => {
  setOrigin(local)
  vi.mocked(getCompanionAuth).mockReturnValue('local')
  vi.stubGlobal('fetch', request)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('Windows account boundary', () => {
  it.each(['https://example.org', 'http://127.0.0.1:13181', 'http://192.168.0.1:13180', 'chrome-extension://test'])(
    'does not submit secrets or check accounts from %s', async origin => {
      setOrigin(origin)
      expect(await onlineApi.read()).toBeNull()
      await expect(onlineApi.connect({ provider: 'todoist', mode: 'token', token: 'example' })).rejects.toThrow()
      expect(request).not.toHaveBeenCalled()
    },
  )
  it('does not trust a loopback URL alone', async () => {
    vi.mocked(getCompanionAuth).mockReturnValue('remote')
    await expect(openWebStore()).rejects.toThrow()
    expect(request).not.toHaveBeenCalled()
  })
  it('does not enable a missing component and strips unrecognized data', async () => {
    request.mockResolvedValueOnce(Response.json({ installed: false, enabled: true, providers: {
      bogus: { connected: true }, twitch: { connected: true, mode: 'oauth', account: 'a', token: 'unused' },
    } }))
    expect(await onlineApi.read()).toEqual({ installed: false, enabled: false, providers: {
      twitch: { connected: true, mode: 'oauth', account: 'a' },
    } })
    expect(request).toHaveBeenCalledWith('/api/online/status', expect.objectContaining({ method: 'GET', mode: 'same-origin', redirect: 'error' }))
  })
  it('sends only the account and supported request fields to the local service', async () => {
    request.mockResolvedValueOnce(Response.json({ status: 200, data: { id: 1 } }))
    const result = await onlineRequest('google', '/tasks/v1/lists/xyz/tasks/abc?mode=a%20b', {
      expectedAccount: 'g1', method: 'PATCH', body: { title: 'Updated' },
      headers: { 'If-Match': 'previous', Authorization: 'ignored', 'X-Request-Id': 'abc' },
    })
    expect(result).toEqual({ id: 1 })
    const [url, options] = request.mock.calls[0]
    expect(url).toBe('/api/online/request')
    expect(options.headers['X-MyRoom-Online']).toBe('1')
    expect(JSON.parse(options.body)).toEqual({
      method: 'PATCH', path: '/tasks/v1/lists/xyz/tasks/abc', query: { mode: 'a b' }, provider: 'google',
      expectedAccount: 'g1', ifMatch: 'previous', requestId: 'abc', body: { title: 'Updated' },
    })
  })
  it('rejects non-relative targets and surfaces provider conflicts without exposing response data', async () => {
    await expect(onlineRequest('youtube', '//other.test/')).rejects.toMatchObject({ status: 400 })
    expect(request).not.toHaveBeenCalled()
    request.mockResolvedValueOnce(Response.json({ status: 412, data: 'unused' }))
    await expect(onlineRequest('google', '/tasks/v1/lists/x/tasks')).rejects.toMatchObject({
      status: 412, message: 'The item changed. Refresh the preview before syncing.',
    })
  })
})
