import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFrameLoop } from './frameLoop'

function display(hz: number, eco = false) {
  let callback: FrameRequestCallback | undefined
  let time = 0
  let moving = false
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    callback = next
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => { callback = undefined })
  const step = vi.fn(() => false)
  const onSlow = vi.fn()
  const loop = createFrameLoop({ eco, step, onSlow, ready: () => true, busy: () => moving, calls: () => 1, stillEvery: 0 })
  loop.schedule()
  function run(seconds: number, active = false) {
    moving = active
    const before = step.mock.calls.length
    for (let i = 0; i < seconds * hz; i++) {
      time += 1000 / hz
      callback?.(time)
    }
    return step.mock.calls.length - before
  }
  return { loop, step, onSlow, run }
}

afterEach(() => vi.unstubAllGlobals())

describe('wallpaper draw budget', () => {
  it.each([60, 120, 144, 165])('keeps a steady cadence at %i Hz', (hz) => {
    const normal = display(hz)
    expect(normal.run(10)).toBe(300)
    expect(normal.run(10, true)).toBe(600)
    expect(normal.loop.ratioCap()).toBe(2)
    normal.loop.dispose()
    const eco = display(hz, true)
    expect(eco.run(10)).toBe(120)
    expect(eco.run(10, true)).toBe(600)
    expect(eco.loop.ratioCap()).toBe(1)
    expect(eco.onSlow).not.toHaveBeenCalled()
    eco.loop.dispose()
  })

  it('backs off even under sustained 125 ms frames, never for idle drift', () => {
    const { run, onSlow, loop } = display(8)
    run(20)
    expect(onSlow).not.toHaveBeenCalled()
    run(20, true)
    expect(onSlow.mock.calls).toEqual([[1.5], [1], [0.75]])
    loop.dispose()
  })

  it('draws still updates on demand and defers hidden updates until resumed', () => {
    const { loop, run, step, onSlow } = display(60)
    loop.setStill(true)
    loop.wake()
    expect(step).toHaveBeenCalledOnce()
    expect(run(5)).toBe(0)
    loop.setRunning(false)
    const settle = vi.fn()
    loop.wake(settle)
    loop.renderOnce()
    expect(settle).toHaveBeenCalledOnce()
    expect(step).toHaveBeenCalledOnce()
    loop.setStill(false)
    expect(run(60)).toBe(0)
    loop.setRunning(true)
    expect(run(5, true)).toBe(300)
    expect(onSlow).not.toHaveBeenCalled()
    loop.dispose()
    expect(run(5)).toBe(0)
  })
})
