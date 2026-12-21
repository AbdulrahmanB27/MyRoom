import { useEffect, useRef, useState } from 'react'
import { BarChart3, RefreshCw, Search } from 'lucide-react'
import { create } from 'zustand'
import { Button, Input, Panel } from '@/design/components'
import { Sparkline } from '@/design/charts'
import { creatorStats, type Creator, type CreatorReport } from './creatorStats'
import { onlineRequest } from './client'
import { useOnline } from './useOnline'

const labels = { twitch: 'Twitch', youtube: 'YouTube' }
const format = (n: number | null) => n == null ? 'Unavailable' : n.toLocaleString()

// A widget can show public figures from a deliberate lookup. Never poll from a wallpaper
// or copy a private report to storage, a backup or another device.
type Snap = { name: string; stats: CreatorReport['stats']; time: string; account: string }
const useSnapshots = create<Partial<Record<Creator, Snap>>>(() => ({}))

function CreatorWidget({ provider }: { provider: Creator }) {
  const { status } = useOnline()
  const connection = status?.providers[provider]
  const snapshot = useSnapshots(state => state[provider])
  if (!status?.enabled || !connection?.connected) return <span className="text-xs text-ink-soft">Connect in Settings → Online services</span>
  if (!snapshot || connection.account !== snapshot.account) return <span className="text-xs text-ink-soft">Open to look up a channel</span>
  return (
    <span className="block space-y-1 text-xs">
      <span className="block truncate font-medium">{snapshot.name}</span>
      {snapshot.stats.map(([label, value]) => (
        <span key={label} className="flex justify-between gap-2 text-ink-soft">
          {label} <span className="font-semibold text-ink tabular-nums">{format(value)}</span>
        </span>
      ))}
      <span className="block text-2xs text-ink-faint">{snapshot.time}</span>
    </span>
  )
}

function Report({ report, provider }: { report: CreatorReport; provider: Creator }) {
  const breakdown = report.breakdown
  return (
    <Panel className="space-y-5">
      <div>
        <h3 className="text-lg font-semibold break-words">{report.name}</h3>
        <p className="text-xs text-ink-soft">{report.detail}</p>
      </div>
      <dl className={`grid grid-cols-2 gap-4 border-y border-line py-4 ${provider === 'youtube' ? 'md:grid-cols-3' : ''}`}>
        {report.stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums">{format(value)}</dd>
          </div>
        ))}
      </dl>
      {breakdown && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">{breakdown.heading}</h4>
          {provider === 'youtube' && (
            <Sparkline values={breakdown.rows.map(row => row.views)} height={80} accent="var(--color-calendar)" label="Daily views, oldest first" area />
          )}
          <details open={provider === 'twitch'}>
            <summary className="cursor-pointer text-xs text-ink-soft">View counts</summary>
            <ul className="mt-2 divide-y divide-line">
              {breakdown.rows.slice().reverse().map(({ label, views }, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 break-words">{label}</span>
                  <span className="shrink-0 tabular-nums">{format(views)}</span>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
      {report.note && <p className="text-xs text-ink-soft">{report.note}</p>}
    </Panel>
  )
}

function Lookup({ provider, account, owner }: { provider: Creator; account: string; owner: boolean }) {
  const [search, setSearch] = useState('')
  const [loaded, setLoaded] = useState<{ query: string; report: CreatorReport; time: string }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  async function load(query: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setLoaded(undefined)
    try {
      const report = await creatorStats(provider, query, (id, path) => onlineRequest(id, path, { expectedAccount: account }))
      if (!mounted.current) return
      const time = new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
      setLoaded({ query, report, time })
      useSnapshots.setState({ [provider]: { account, name: report.name, stats: report.stats.slice(0, 2), time } })
    } catch (reason) {
      if (mounted.current) setError(reason instanceof Error ? reason.message : 'Could not load this channel.')
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {owner && (
        <Button variant="primary" disabled={busy} onClick={() => void load('')}>
          <BarChart3 className="size-4" /> My creator report
        </Button>
      )}
      <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); if (search.trim()) void load(search.trim()) }}>
        <Input aria-label="Public channel" className="min-w-40 flex-1" value={search} maxLength={100}
          placeholder={provider === 'youtube' ? '@handle or channel ID' : 'Twitch login name'}
          onChange={event => setSearch(event.target.value)} />
        <Button disabled={busy || !search.trim()} type="submit"><Search className="size-4" /> Public stats</Button>
      </form>
      <p className="text-xs text-ink-soft">
        Your widget shows the most recent public figures in this window. Private metrics stay here.
        {!owner && ' Connect a creator account in Settings to see private analytics.'}
      </p>
      {busy && <p role="status" className="text-sm text-ink-soft">Loading channel…</p>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {loaded && (
        <>
          <Report provider={provider} report={loaded.report} />
          <div className="flex items-center justify-between gap-2 text-xs text-ink-soft">
            Updated {loaded.time}
            <Button size="sm" onClick={() => void load(loaded.query)}><RefreshCw className="size-3.5" /> Refresh</Button>
          </div>
        </>
      )}
    </div>
  )
}

function CreatorView({ provider }: { provider: Creator }) {
  const { status, revision } = useOnline()
  const connection = status?.providers[provider]
  if (status === undefined) return <p role="status">Checking connection…</p>
  if (!status?.enabled || !connection?.connected) {
    return <Panel>Open Settings → Online services in MyRoom for Windows and connect {labels[provider]} to load channel stats.</Panel>
  }
  return <Lookup key={revision} provider={provider} account={connection.account} owner={connection.mode !== 'key'} />
}

export const TwitchView = () => <CreatorView provider="twitch" />
export const TwitchWidget = () => <CreatorWidget provider="twitch" />
export const YouTubeView = () => <CreatorView provider="youtube" />
export const YouTubeWidget = () => <CreatorWidget provider="youtube" />
