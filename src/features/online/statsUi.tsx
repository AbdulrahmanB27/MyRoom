import { useState } from 'react'
import { Bookmark, BookmarkCheck, RefreshCw, Search } from 'lucide-react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { addDays, daysBetween, formatShortDate, todayKey } from '@/core/utils/dates'
import { BarChart, bucketDays, formatNumber, Section, Sparkline, Stats, StatTile } from '@/design/charts'
import { Button, Input, Panel, ProgressBar, SegmentedControl } from '@/design/components'
import { cn } from '@/design/cn'
import { signed } from './statsFormat'
import { change, watchCollections, watchlist, type Figures, type Tracked } from './watchlist'

/** The pieces the creator reports are laid out from. */

/** Loading, failure, and when it was read. */
export function ReportStatus({ busy, error, time, refresh, what }: {
  busy: boolean
  error?: string
  time?: number
  refresh: () => void
  what: string
}) {
  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="alert" className="min-w-0 text-sm text-danger">{error}</p>
        <Button size="sm" onClick={refresh}>Try again</Button>
      </div>
    )
  }
  return (
    <div className="flex min-h-8 items-center justify-between gap-2 text-xs text-ink-soft">
      <span role="status">{busy ? `Loading ${what}…` : time ? 'Updated ' + new Date(time).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}</span>
      {time && <Button size="sm" variant="ghost" onClick={refresh}><RefreshCw className="size-3.5" /> Refresh</Button>}
    </div>
  )
}

/** Whose report: your own, one you follow, or anyone's by name. */
export function ChannelPicker({ own, ownKey, tracked, value, onChange, accent, placeholder, lookup }: {
  /** The signed-in account can show its own report. */
  own: boolean
  /** That account's key once known: followed too, it needs no second chip. */
  ownKey?: string
  tracked: Tracked[]
  value: string
  onChange: (key: string) => void
  accent: string
  placeholder: string
  /** The key a search stands for; throws what is wrong with it. */
  lookup: (search: string) => string
}) {
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const chips = [...(own ? [{ key: '', name: 'My channel' }] : []), ...tracked.filter((item) => !own || item.key !== ownKey)]
  return (
    <div className="space-y-3">
      <form className="flex gap-2" onSubmit={(event) => {
        event.preventDefault()
        if (!search.trim()) return
        try {
          onChange(lookup(search))
          setSearch('')
          setError('')
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : 'Check the name.')
        }
      }}>
        <Input aria-label="Look up a channel" className="min-w-0 flex-1" value={search} maxLength={200} placeholder={placeholder}
          onChange={(event) => setSearch(event.target.value)} />
        <Button type="submit" disabled={!search.trim()}><Search className="size-4" /> Look up</Button>
      </form>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Channels">
          {chips.map((chip) => {
            const active = chip.key === value
            return (
              <button key={chip.key || 'mine'} type="button" aria-pressed={active} onClick={() => onChange(chip.key)}
                className={cn('max-w-56 truncate rounded-full border px-3 py-1 text-xs transition-colors duration-150 pointer-coarse:min-h-11',
                  active ? 'font-medium text-ink' : 'border-line text-ink-soft hover:bg-surface-2 hover:text-ink')}
                style={active ? { borderColor: accent, backgroundColor: `color-mix(in oklab, ${accent} 14%, var(--color-surface))` } : undefined}>
                {chip.name}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Follow or stop following. Following keeps a day-by-day record of public figures. */
export function FollowButton({ provider, id, name, values, tracked }: {
  provider: keyof typeof watchCollections
  id: string
  name: string
  values: Figures
  tracked: Tracked[]
}) {
  const storage = useStorage()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const following = tracked.some((item) => item.key === id)
  async function toggle() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const list = watchlist(storage, watchCollections[provider])
      await (following ? list.remove(id) : list.add(id, name, values))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <span className="flex flex-col items-end gap-1">
      <Button size="sm" disabled={busy} aria-pressed={following} onClick={() => void toggle()}
        data-tip={following ? 'Stop following and delete its history' : 'Keep its public figures day by day'} data-tip-align="end">
        {following ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
        {following ? 'Following' : 'Follow'}
      </Button>
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </span>
  )
}

/** A followed total over time: the line of its looks and what it gained each day. */
export function History({ item, figures, accent }: { item: Tracked; figures: { key: string; label: string }[]; accent: string }) {
  const offered = figures.filter(({ key }) => item.samples.some((sample) => sample.values[key] !== undefined))
  const [picked, setPicked] = useState('')
  const figure = offered.find(({ key }) => key === picked) ?? offered[0]
  if (!figure) return null
  const samples = item.samples.filter((sample) => sample.values[figure.key] !== undefined)
  const first = samples[0]
  const last = samples[samples.length - 1]
  const gained: Record<string, number> = {}
  samples.forEach((sample, i) => {
    if (!i) return
    // Days nobody looked share the change evenly, so a gap isn't one tall bar.
    const from = samples[i - 1]
    const gap = daysBetween(from.day, sample.day)
    for (let day = 1; day <= gap; day++) {
      gained[addDays(from.day, day)] = Math.max(0, (sample.values[figure.key] - from.values[figure.key]) / gap)
    }
  })
  return (
    <Section title="History" action={offered.length > 1 && (
      <SegmentedControl aria-label="Figure" activation="auto" accent={accent} value={figure.key} onChange={setPicked}
        options={offered.map(({ key, label }) => ({ value: key, label }))} />
    )} note="One reading for each day you open this report. Growth on the days between is spread evenly.">
      {samples.length < 2 ? (
        <p className="text-sm text-ink-soft">First reading saved {formatShortDate(first.day)}: {formatNumber(last.values[figure.key])}. Open this report on another day to start the chart.</p>
      ) : <>
        <Stats>
          <StatTile label={figure.label} value={last.values[figure.key]} hint={formatShortDate(last.day)} />
          {[7, 30].map((days) => {
            const moved = change(item.samples, figure.key, days)
            return moved && <StatTile key={days} label={`Last ${days} days`} value={signed(moved.value)} hint={'since ' + formatShortDate(moved.since)} />
          })}
        </Stats>
        <Sparkline values={samples.map((sample) => sample.values[figure.key])} accent={accent} height={72} area
          label={`${figure.label} from ${formatShortDate(first.day)} to ${formatShortDate(last.day)}`} />
        <BarChart label={figure.label + ' gained'} accent={accent} labels="max" height={104}
          data={bucketDays(gained, addDays(first.day, 1), last.day)} />
      </>}
    </Section>
  )
}

/** Everyone followed, side by side on one figure. */
export function Compare({ tracked, figures, accent, onOpen, noun }: {
  tracked: Tracked[]
  figures: { key: string; label: string }[]
  accent: string
  onOpen: (key: string) => void
  noun: string
}) {
  const [picked, setPicked] = useState(figures[0].key)
  const rows = tracked.flatMap((item) => {
    const last = item.samples.filter((sample) => sample.values[picked] !== undefined).at(-1)
    return last ? [{ item, last, value: last.values[picked] }] : []
  }).sort((a, b) => b.value - a.value)
  const max = Math.max(0, ...rows.map((row) => row.value))
  if (tracked.length < 2) {
    return <Panel className="text-sm text-ink-soft">Follow two or more {noun} to compare them here.</Panel>
  }
  return (
    <Section title="Compare" action={figures.length > 1 && (
      <SegmentedControl aria-label="Figure" activation="auto" accent={accent} value={picked} onChange={setPicked}
        options={figures.map(({ key, label }) => ({ value: key, label }))} />
    )} note="Figures are from the last time each was opened.">
      <ol className="space-y-3">
        {rows.map(({ item, last, value }) => {
          const moved = change(item.samples, picked, 30)
          return (
            <li key={item.key} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <button type="button" className="min-w-0 truncate text-left font-medium underline-offset-2 hover:underline" onClick={() => onOpen(item.key)}>{item.name}</button>
                <span className="shrink-0 font-semibold tabular-nums">{formatNumber(value)}</span>
              </div>
              <ProgressBar value={value} max={max} accent={accent} label={item.name} />
              <p className="text-xs text-ink-soft">
                {last.day === todayKey() ? 'Today' : formatShortDate(last.day)}{moved && ` · ${signed(moved.value)} since ${formatShortDate(moved.since)}`}
              </p>
            </li>
          )
        })}
      </ol>
    </Section>
  )
}

/** A widget's lines: names left, figures right. Spans, since a widget is a button. */
export function WidgetFigures({ name, rows, trend, accent, note }: {
  name: string
  rows: [string, string][]
  trend?: number[]
  accent: string
  note?: string
}) {
  return (
    <span className="block space-y-1 text-xs">
      <span className="block truncate font-medium">{name}</span>
      {rows.map(([label, value]) => (
        <span key={label} className="flex justify-between gap-2 text-ink-soft">
          <span className="truncate">{label}</span><span className="font-semibold text-ink tabular-nums">{value}</span>
        </span>
      ))}
      {trend && trend.length > 1 && <Sparkline values={trend} accent={accent} height={28} area />}
      {note && <span className="block text-2xs text-ink-faint">{note}</span>}
    </span>
  )
}
