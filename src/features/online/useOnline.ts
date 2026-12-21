import { useEffect } from 'react'
import { create } from 'zustand'
import { isDesktopOrigin, onlineApi, type OnlineStatus } from './client'

interface OnlineState {
  /** Undefined during discovery, null on a surface without the local desktop API. */
  status?: OnlineStatus | null
  error?: string
  revision: number
}

const useOnlineState = create<OnlineState>(() => ({ revision: 0 }))
let revision = 0
let consumers = 0
let channel: BroadcastChannel | undefined

function publish(next: OnlineStatus | null, error?: string) {
  const current = useOnlineState.getState()
  if (current.error === error && JSON.stringify(current.status) === JSON.stringify(next)) return
  useOnlineState.setState({ status: next, error, revision: current.revision + 1 })
}

export async function refreshOnline() {
  const request = ++revision
  try {
    const value = await onlineApi.read()
    if (request === revision) publish(value)
  } catch {
    if (request === revision) publish(null, 'Online services could not be reached. Check the desktop app and try again.')
  }
}

export function changeOnline(next: OnlineStatus) {
  revision++
  publish(next)
  channel?.postMessage('refresh')
}

function subscribe() {
  if (consumers++ === 0) {
    void refreshOnline()
    if (isDesktopOrigin()) {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('myroom-online-state')
        channel.onmessage = () => void refreshOnline()
      }
      window.addEventListener('focus', refreshOnline)
    }
  }
  return () => {
    if (--consumers === 0) {
      channel?.close()
      channel = undefined
      window.removeEventListener('focus', refreshOnline)
      revision++
      useOnlineState.setState({ status: undefined, error: undefined })
    }
  }
}

export function useOnline() {
  const value = useOnlineState()
  useEffect(subscribe, [])
  return value
}
