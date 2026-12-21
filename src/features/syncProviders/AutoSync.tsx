import { useEffect } from 'react'
import { registry } from '@/core/registry/registry'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { isDesktopOrigin, onlineApi, onlineRequest } from '@/features/online/client'
import { useOnline } from '@/features/online/useOnline'
import { interval, runExclusive, type Accounts } from './background'

interface Props {
  once?: boolean
  onComplete?: (ok: boolean) => void
}

async function hostRoom() {
  if (!isDesktopOrigin()) return false
  const ping = await fetch('/api/ping', {
    cache: 'no-store', mode: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(5000),
  })
  if (!ping.ok) return false
  const info = await ping.json()
  return info.app === 'myroom-companion' && info.ok === true && info.following === false
}

/** A single pass in the hidden tray window, periodic checks in a visible desktop session. */
export function AutoSync({ once = false, onComplete }: Props) {
  const storage = useStorage()
  const { status, revision } = useOnline()
  useEffect(() => {
    if (status === undefined) return
    let open = true
    const active = () => open && navigator.onLine && isDesktopOrigin()
    const accounts: Accounts = {}
    for (const id of ['google', 'microsoft', 'todoist'] as const) {
      const provider = status?.providers[id]
      if (provider?.connected && provider.account) accounts[id] = provider.account
    }

    async function tick(force = false) {
      if (!status?.enabled || !Object.keys(accounts).length || !active() || storage.kind !== 'companion') return false
      if (!await hostRoom() || !active()) return false
      return runExclusive({
        storage, device: window.localStorage, accounts, active, force,
        planner: (id) => registry.get(id)?.capabilities?.sync,
        request: (connection, path, options) => {
          if (!active() || !accounts[connection]) throw new Error('Sync paused.')
          return onlineRequest(connection, path, { ...options, expectedAccount: accounts[connection] })
        },
        authorized: async (connection, account) => {
          if (!active() || !await hostRoom()) return false
          const current = await onlineApi.read()
          const grant = current?.providers[connection]
          return Boolean(active() && current?.enabled && grant?.connected && grant.account === account)
        },
      })
    }
    const start = (force = false) => {
      void tick(force).catch(() => false).then((ok) => {
        if (open && once) onComplete?.(ok)
      })
    }
    const reconnect = () => start(true)
    const first = window.setTimeout(() => start(!once && revision > 1), 0)
    const periodic = !once && status?.enabled ? window.setInterval(start, interval) : undefined
    if (!once && status?.enabled) window.addEventListener('online', reconnect)
    return () => {
      open = false
      window.clearTimeout(first)
      window.clearInterval(periodic)
      window.removeEventListener('online', reconnect)
    }
  }, [status, storage, once, onComplete, revision])
  return null
}
