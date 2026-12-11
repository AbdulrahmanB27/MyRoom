import { useEffect } from 'react'
import { create } from 'zustand'
import {
  fetchLiveWallpaper, installLiveWallpaper, selectLiveWallpaper, type LiveWallpaperState,
} from '@/adapters/companion/liveWallpaperApi'
import { getCompanionAuth, getCompanionUrl } from '@/core/storage/companionDetect'

const channelName = 'myroom-live-wallpaper'
const refreshEveryMs = 6000
const useLiveWallpaperStore = create<{ current: LiveWallpaperState | null | undefined }>()(() => ({ current: undefined }))

let revision = 0
let unsupported = false
let refreshInFlight: Promise<void> | undefined
let listeners = 0
let channel: BroadcastChannel | undefined
let stopWatching: (() => void) | undefined

function localCompanion(): string | undefined {
  const origin = window.location.origin
  const desktopPage = origin === 'http://127.0.0.1:13180' || origin === 'http://localhost:13180'
  return desktopPage && getCompanionAuth() === 'local' ? getCompanionUrl() : undefined
}

function refresh() {
  const base = localCompanion()
  if (base === undefined || unsupported || refreshInFlight) return
  const requestRevision = revision
  refreshInFlight = fetchLiveWallpaper(base)
    .then((current) => {
      if (requestRevision !== revision) return
      unsupported = current === null
      const previous = useLiveWallpaperStore.getState().current
      if (current && previous && previous.revision === current.revision && previous.enabled === current.enabled) return
      useLiveWallpaperStore.setState({ current })
    })
    .catch(() => {
      if (requestRevision === revision && useLiveWallpaperStore.getState().current === undefined) {
        useLiveWallpaperStore.setState({ current: null })
      }
    })
    .finally(() => { refreshInFlight = undefined })
}

function watch() {
  listeners++
  if (listeners === 1) {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(channelName)
      channel.addEventListener('message', refresh)
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    const timer = window.setInterval(refresh, refreshEveryMs)
    stopWatching = () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      channel?.close()
      channel = undefined
    }
    refresh()
  }
  return () => {
    listeners--
    if (listeners === 0) {
      stopWatching?.()
      stopWatching = undefined
    }
  }
}

/** Undefined while checking, null on devices without a compatible local desktop app. */
export function useLiveWallpaper(active = true): LiveWallpaperState | null | undefined {
  const current = useLiveWallpaperStore((state) => state.current)
  const available = active && localCompanion() !== undefined
  useEffect(() => available ? watch() : undefined, [available])
  return available ? current : null
}

async function changeWallpaper(change: (base: string) => Promise<LiveWallpaperState>) {
  const base = localCompanion()
  if (base === undefined) throw new Error('Open Settings from MyRoom for Windows to change the live wallpaper.')
  const current = await change(base)
  revision++
  useLiveWallpaperStore.setState({ current })
  channel?.postMessage(null)
}

export function importWallpaper(file: File) {
  return changeWallpaper((base) => installLiveWallpaper(base, file))
}

export function setLiveWallpaperEnabled(enabled: boolean) {
  return changeWallpaper((base) => selectLiveWallpaper(base, enabled))
}
