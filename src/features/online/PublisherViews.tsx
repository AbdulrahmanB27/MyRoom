import { useState } from 'react'
import { Activity, Gamepad2, Search } from 'lucide-react'
import { Button, Input, Panel, Select } from '@/design/components'
import { Sparkline } from '@/design/charts'
import { useOnline } from './useOnline'
import { creatorGames, playApps, playRates, publicGame, type DailyRate, type Experience, type PlayApp } from './publisherStats'

const message = (e: unknown) => e instanceof Error ? e.message : 'Could not load this report.'
const percent = (rate: number) => rate.toLocaleString(undefined, { style: 'percent', maximumFractionDigits: 3 })

function GameCard({ game }: { game: Experience }) {
  return (
    <Panel className="space-y-3">
      <div>
        <h3 className="font-semibold wrap-anywhere">{game.name}</h3>
        <p className="text-xs text-ink-soft">{game.creator.name} · Universe {game.id}</p>
      </div>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-3 border-t border-line pt-3">
        {([['Playing now', game.playing], ['Visits', game.visits], ['Favorites', game.favoritedCount]] as const).map(([label, number]) => (
          <div key={label}>
            <dt className="text-xs text-ink-soft">{label}</dt>
            <dd className="text-base font-semibold tabular-nums">{number?.toLocaleString() ?? 'Unavailable'}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

function Experiences({ account }: { account?: string }) {
  const [search, setSearch] = useState('')
  const [games, setGames] = useState<Experience[]>()
  const [next, setNext] = useState<string>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function load(mode: 'mine' | 'public' | 'more') {
    if (busy) return
    setBusy(true)
    setError('')
    if (mode !== 'more') {
      setGames(undefined)
      setNext(undefined)
    }
    try {
      if (mode === 'public') {
        setGames([await publicGame(search)])
      } else if (account) {
        const page = await creatorGames(account, mode === 'more' ? next : undefined)
        const all = [...(mode === 'more' ? games ?? [] : []), ...page.games]
        setGames([...new Map(all.map(game => [game.id, game])).values()])
        setNext(page.next)
      }
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-4">
      {account && <Button variant="primary" disabled={busy} onClick={() => void load('mine')}>
        <Gamepad2 className="size-4" /> My experiences
      </Button>}
      <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); void load('public') }}>
        <Input aria-label="Roblox experience" className="min-w-40 flex-1" maxLength={1000}
          value={search} onChange={event => setSearch(event.target.value)} placeholder="Roblox game link or universe ID" />
        <Button type="submit" disabled={busy || !search.trim()}><Search className="size-4" /> Look up</Button>
      </form>
      <p className="text-xs text-ink-soft">
        {account ? 'My experiences lists public games you own. Paste a game link to check group experiences.' :
          'Look up a public experience without signing in. Only the numeric ID goes to Roblox.'}
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {games?.map(game => <GameCard key={game.id} game={game} />)}
      {games?.length === 0 && !busy && <p>No public experiences found.</p>}
      {busy && <p role="status">Loading experiences…</p>}
      {next && <Button disabled={busy} onClick={() => void load('more')}>Load more</Button>}
    </div>
  )
}

export function RobloxView() {
  const { status, revision } = useOnline()
  if (!status?.enabled) return <Panel>Turn on Online services in MyRoom for Windows to look up an experience.</Panel>
  return <Experiences key={revision} account={status.providers.roblox?.account} />
}

export function RobloxWidget() {
  const { status } = useOnline()
  return <span className="text-xs text-ink-soft">{status?.enabled ? 'Open for live players, visits and favorites' : 'Enable Online services to look up an experience'}</span>
}

function RateCard({ name, days }: { name: string; days: DailyRate[] | null }) {
  const latest = days?.at(-1)
  return (
    <Panel className="min-w-0 space-y-2">
      <h3 className="text-sm font-semibold">{name}</h3>
      {days && latest ? <>
        <div className="text-2xl font-semibold tabular-nums">{percent(latest.rate)}</div>
        <p className="text-xs text-ink-soft">{latest.day} · Latest available</p>
        {days.length > 1 && <Sparkline values={days.map(day => day.rate)} height={60} label={name + ' by day'} accent="var(--color-tasks)" area />}
        <details>
          <summary className="cursor-pointer text-xs">Daily rates</summary>
          {days.map(day => <p key={day.day} className="flex justify-between gap-2 pt-1 text-xs tabular-nums">
            <span>{day.day}</span><span>{percent(day.rate)}</span>
          </p>)}
        </details>
      </> : <p className="text-xs text-ink-soft">{days ? 'No daily data yet.' : 'Report unavailable. Check Play Console access.'}</p>}
    </Panel>
  )
}

function PlayReport({ account }: { account: string }) {
  const [apps, setApps] = useState<PlayApp[]>()
  const [selected, setSelected] = useState('')
  const [report, setReport] = useState<{ crashes: DailyRate[] | null; anrs: DailyRate[] | null }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    if (busy) return
    setBusy(true)
    setError('')
    setReport(undefined)
    try {
      const options = apps?.length ? apps : await playApps(account)
      setApps(options)
      const app = options.find(option => option.packageName === selected) ?? options[0]
      if (!app) return
      setSelected(app.packageName)
      const [crashes, anrs] = await Promise.all([
        playRates(account, app, 'crashRate').catch(() => null),
        playRates(account, app, 'anrRate').catch(() => null),
      ])
      setReport({ crashes, anrs })
    } catch (reason) {
      setError(message(reason))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {!!apps?.length && <Select aria-label="Play Console app" className="min-w-0 flex-1" value={selected} disabled={busy}
          onChange={event => { setSelected(event.target.value); setReport(undefined) }}>
          {apps.map(app => <option key={app.packageName} value={app.packageName}>{app.displayName || app.packageName}</option>)}
        </Select>}
        <Button variant="primary" disabled={busy} onClick={() => void load()}><Activity className="size-4" />
          {busy ? 'Loading…' : report ? 'Refresh' : 'Load vitals'}
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {apps?.length === 0 && <p>No accessible apps found. Check your Play Console permissions.</p>}
      <p className="text-sm text-ink-soft">Share of daily users who experienced a crash or an unresponsive app (ANR). Each chart covers up to seven available reporting days.</p>
      {report && <>
        <p className="text-xs text-ink-soft wrap-anywhere">{selected}</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(13rem,100%),1fr))] gap-3">
          <RateCard name="Crash rate" days={report.crashes} />
          <RateCard name="ANR rate" days={report.anrs} />
        </div>
      </>}
    </div>
  )
}

export function PlayView() {
  const { status, revision } = useOnline()
  const account = status?.providers.play?.account
  if (!status?.enabled || !account) return <Panel>Connect Google Play Console under Settings → Online services in MyRoom for Windows.</Panel>
  return <PlayReport account={account} key={revision} />
}

export function PlayWidget() {
  return <span className="text-xs text-ink-soft">Open to check Android crash and ANR rates</span>
}
