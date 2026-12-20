import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { announceLocalDataChange, useRemoteChanges } from '@/core/storage/changeFeed'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { roomDataRevision, subscribeRoomData } from './useWidgetRefreshKey'

describe('room data shared by widgets, counts, monitor lines and glows', () => {
  let revision: string
  let unsubscribe: () => void

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59))
    vi.stubGlobal('document', new EventTarget())
    revision = roomDataRevision()
    unsubscribe = subscribeRoomData(() => {
      revision = roomDataRevision()
    })
  })

  afterEach(() => {
    unsubscribe()
    useQuickAdd.setState(useQuickAdd.getInitialState())
    useRemoteChanges.setState(useRemoteChanges.getInitialState())
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('refreshes after capture without leaving the room and still follows Undo', () => {
    const initial = revision
    useQuickAdd.getState().show()
    expect(revision).toBe(initial)
    useQuickAdd.getState().markAdded()
    expect(revision).not.toBe(initial)
    const captured = revision
    announceLocalDataChange()
    expect(revision).not.toBe(captured)
  })

  it('refreshes at each local midnight', () => {
    const initial = revision
    vi.advanceTimersByTime(999)
    expect(revision).toBe(initial)
    vi.advanceTimersByTime(1)
    expect(revision).toMatch(/2027-01-01$/)
    vi.advanceTimersToNextTimer()
    expect(revision).toMatch(/2027-01-02$/)
  })

  it('catches up when shown after sleep, then stops listening on unmount', () => {
    vi.setSystemTime(new Date(2027, 0, 2, 8))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(revision).toMatch(/2027-01-02$/)
    unsubscribe()
    expect(vi.getTimerCount()).toBe(0)
    const last = revision
    useQuickAdd.getState().markAdded()
    document.dispatchEvent(new Event('visibilitychange'))
    expect(revision).toBe(last)
  })
})
