import { afterEach, describe, expect, it, vi } from 'vitest'
import { randomUUID } from './uuid'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('randomUUID', () => {
  afterEach(() => vi.restoreAllMocks())

  it('returns well-formed, unique v4 ids', () => {
    const ids = new Set(Array.from({ length: 200 }, randomUUID))
    expect(ids.size).toBe(200)
    for (const id of ids) expect(id).toMatch(V4)
  })

  it('still works when crypto.randomUUID is missing (plain-http origins)', () => {
    // Wi-Fi devices reach the companion over http://192.168.x.x, where
    // browsers withhold crypto.randomUUID; getRandomValues stays available.
    vi.spyOn(crypto, 'randomUUID').mockImplementation(undefined as never)
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    expect(typeof crypto.randomUUID).not.toBe('function')
    const id = randomUUID()
    expect(id).toMatch(V4)
    expect(randomUUID()).not.toBe(id)
  })
})
