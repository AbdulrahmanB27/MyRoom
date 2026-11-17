import { afterEach, describe, expect, it, vi } from 'vitest'
import { readRaised } from './browserRaiser'

describe('what a browser has raised', () => {
  const now = Date.UTC(2026, 10, 17, 9)
  const day = 24 * 60 * 60_000

  it('is read back whatever was stored, without what is too old to matter', () => {
    const stored = JSON.stringify({ 'morning:2026-11-17': now - 1000, 'morning:2026-11-12': now - 5 * day, odd: 'yesterday' })
    expect(readRaised(stored, now)).toEqual({ 'morning:2026-11-17': now - 1000 })
    expect(readRaised(null, now)).toEqual({})
    expect(readRaised('not json', now)).toEqual({})
    expect(readRaised('[1, 2]', now)).toEqual({})
  })
})

describe('the one raising tab', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  /** A browser with Web Locks: the lock is granted when `grant` is called. */
  function withLocks() {
    const requests: Array<() => unknown> = []
    vi.stubGlobal('navigator', { locks: { request: (_name: string, held: () => unknown) => (requests.push(held), new Promise(() => {})) } })
    return { requests, grant: () => requests.forEach((held) => held()) }
  }

  it('asks for the lock once, however many planners a page has had, and tells them all', async () => {
    const { requests, grant } = withLocks()
    const { whenRaiser } = await import('./browserRaiser')
    const heard: string[] = []
    // The room's planner, then (after a move to simple mode) another: one request between them.
    const unhearRoom = whenRaiser(() => heard.push('room'))
    unhearRoom()
    whenRaiser(() => heard.push('simple'))
    expect(requests).toHaveLength(1)
    expect(heard).toEqual([])
    grant()
    expect(heard).toEqual(['simple'])
    // A planner started once the tab is the raiser hears at once, with no new request.
    whenRaiser(() => heard.push('room again'))
    expect(heard).toEqual(['simple', 'room again'])
    expect(requests).toHaveLength(1)
  })

  it('raises in every tab where the browser has no locks', async () => {
    vi.stubGlobal('navigator', {})
    const { whenRaiser } = await import('./browserRaiser')
    const heard = vi.fn()
    whenRaiser(heard)
    expect(heard).toHaveBeenCalledTimes(1)
  })
})
