import { useMemo, useRef, useState } from 'react'
import { Download, FileSpreadsheet, Trash2 } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { formatShortDate } from '@/core/utils/dates'
import { BarChart, SegmentedBar, StatTile } from '@/design/charts'
import { Button, DateField, Panel, Select } from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { breakdown, labels, measures, readInsights, summarize, template, type Measure, type Post } from './insights'
import { readReport, saveReport } from './storage'

const number = (value?: number) => value === undefined ? '—' : value.toLocaleString()
const percent = (value?: number) => value === undefined ? '—' : value.toLocaleString(undefined, { style: 'percent', maximumFractionDigits: 2 })

function downloadExample() {
  const url = URL.createObjectURL(new Blob([template], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'instagram-insights-example.csv'
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Performance({ posts }: { posts: Post[] }) {
  const [measure, setMeasure] = useState<Measure>()
  const options = measures.filter((key) => posts.some((post) => post.counts[key] !== undefined))
  const by = measure && options.includes(measure) ? measure : options[0]
  const days = new Map<string, number>()
  const ranked = posts.filter((post) => post.counts[by] !== undefined)
  for (const { day, counts } of ranked) days.set(day, (days.get(day) ?? 0) + counts[by]!)
  const data = Array.from(days, ([day, value]) => ({ key: day, name: day, label: day.slice(5), value })).slice(-24)
  ranked.sort((a, b) => b.counts[by]! - a.counts[by]!)
  return (
    <Panel className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Performance by publish date</h3>
        <Select aria-label="Rank posts by" value={by} onChange={(e) => setMeasure(e.target.value as Measure)}>
          {options.map((key) => <option key={key} value={key}>{labels[key]}</option>)}
        </Select>
      </div>
      {data.length > 1 && <>
        <BarChart data={data} label={labels[by] + ' by publish date'} height={122} accent="var(--color-calendar)" />
        <p className="text-xs text-ink-soft">Totals for {days.size > 24 ? 'the latest 24' : 'all'} dates with reported {labels[by].toLowerCase()}.</p>
      </>}
      <h4 className="text-sm font-medium">Top rows by {labels[by].toLowerCase()}</h4>
      <ol className="divide-y divide-line text-sm">
        {ranked.slice(0, 5).map(({ day, counts, title }, index) => (
          <li key={index} className="flex items-center gap-3 py-2">
            <span className="text-xs tabular-nums text-ink-soft">{index + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate" title={title}>{title}</span>
              <span className="text-xs text-ink-soft">{formatShortDate(day)}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{number(counts[by])}</span>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

function Report({ posts }: { posts: Post[] }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const { selected, totals, available, interactions, engagementRate, ratedRows } = useMemo(
    () => summarize(posts, from, to), [posts, from, to],
  )
  const segments = breakdown.map((key) => ({ key, label: labels[key], value: totals[key] ?? 0 }))
  const coverage = (key: Measure) => available[key] === selected.length ? undefined : (available[key] ?? 0) + ' of ' + selected.length + ' rows'
  return (
    <>
      <Panel className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-32 flex-1 space-y-1">
            <div className="text-xs text-ink-soft">From</div>
            <DateField aria-label="Start of publish date range" value={from} onChange={setFrom} max={to || undefined} clearable placeholder="First date" />
          </div>
          <div className="min-w-32 flex-1 space-y-1">
            <div className="text-xs text-ink-soft">Through</div>
            <DateField aria-label="End of publish date range" value={to} onChange={setTo} min={from || undefined} clearable placeholder="Last date" />
          </div>
          <Button variant="ghost" disabled={!from && !to} onClick={() => { setFrom(''); setTo('') }}>All dates</Button>
        </div>
        {selected.length ? <>
          <p className="text-xs text-ink-soft">{selected.length.toLocaleString()} of {posts.length.toLocaleString()} rows · {formatShortDate(selected[0].day)} – {formatShortDate(selected.at(-1)!.day)}</p>
          <div className="grid grid-cols-2 gap-5 border-t border-line pt-4 md:grid-cols-3">
            {(['reach', 'views', 'impressions'] as const).map((key) => totals[key] !== undefined && (
              <StatTile key={key} label={key === 'reach' ? 'Summed reach' : labels[key]} value={number(totals[key])} hint={coverage(key)} />
            ))}
            <StatTile label="Interactions" value={number(interactions)} hint="Reported actions" />
            <StatTile label="Engagement by reach" value={percent(engagementRate)} hint={ratedRows + ' complete rows'} />
          </div>
          <p className="text-xs leading-relaxed text-ink-soft">Reach is summed across rows. People who saw several posts can count more than once. Engagement divides interactions by reach using only rows with positive reach and all four action counts.</p>
        </> : <p role="status" className="text-sm text-ink-soft">No rows fall in this range. Choose different dates or reset to all dates.</p>}
      </Panel>
      {selected.length > 0 && <>
        <Panel className="space-y-4">
          <h3 className="font-semibold">Interaction breakdown</h3>
          {interactions !== undefined && interactions > 0 && <SegmentedBar label="Share of reported interactions" segments={segments} />}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {breakdown.map((key) => <StatTile key={key} label={labels[key]} value={number(totals[key])} hint={coverage(key)} />)}
          </div>
          <p className="text-xs text-ink-soft">A dash means the export has no value. Only reported actions count toward totals.</p>
        </Panel>
        <Performance posts={selected} />
      </>}
    </>
  )
}

interface Preview {
  posts: Post[]
  version?: string
  opened: number
}

export function InstagramView() {
  const storage = useStorage()
  const changed = useRemoteChanges((state) => state.data)
  const saved = useAsyncValue(() => readReport(storage).catch(() => null), [storage, changed], { keepPrevious: true })
  const [preview, setPreview] = useState<Preview>()
  const [busy, setBusy] = useState(false)
  const [dayFirst, setDayFirst] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const posts = preview?.posts ?? saved?.posts

  async function load(file: File) {
    if (busy) return
    setBusy(true)
    setError('')
    setPreview(undefined)
    try {
      setPreview({ posts: await readInsights(file, dayFirst), version: saved?.version, opened: Date.now() })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the CSV.')
    } finally {
      setBusy(false)
    }
  }

  async function persist() {
    if (busy || !saved) return
    setBusy(true)
    setError('')
    try {
      if (!preview && !await confirmAction({
        title: 'Remove this Instagram report?',
        message: 'The saved rows and widget totals will be removed from this room. The original CSV stays on your device.',
        confirmLabel: 'Remove report', tone: 'danger',
      })) return
      await saveReport(storage, preview ? preview.version : saved.version, preview?.posts)
      setPreview(undefined)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the change.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Panel className="space-y-4">
        <div className="flex items-start gap-3">
          <FileSpreadsheet className="mt-1 size-5 shrink-0 text-ink-soft" />
          <div className="space-y-1">
            <h2 className="font-semibold">Post report</h2>
            <p className="text-sm text-ink-soft">Preview a CSV on this device. No Instagram login or file upload is needed.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={input} hidden type="file" accept=".csv,text/csv" aria-label="Instagram insights CSV" onChange={(e) => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (file) void load(file)
          }} />
          <Button variant="primary" disabled={busy} onClick={() => input.current?.click()}>Choose CSV</Button>
          <Button onClick={downloadExample}><Download className="size-4" /> Download example</Button>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">CSV format and date order</summary>
          <div className="mt-3 space-y-3 leading-relaxed text-ink-soft">
            <p>Use one row per post or day. Include Date or Publish time and at least one of Reach, Views, Impressions, Likes, Comments, Shares or Saves. Description and Post ID are optional. Keep IDs unique.</p>
            <p>Use YYYY-MM-DD or choose the order for dates with slashes before selecting a file. Times keep the publish date shown in the export.</p>
            <Select aria-label="Date order for slash dates" value={dayFirst ? 'day' : 'month'} onChange={(e) => setDayFirst(e.target.value === 'day')}>
              <option value="month">Month / day / year</option>
              <option value="day">Day / month / year</option>
            </Select>
            <p>Use English headings and whole-number counts. Comma, semicolon and tab separators are supported. The limit is 8 MB or 20,000 rows.</p>
          </div>
        </details>
        {busy && <p role="status" className="text-sm text-ink-soft">Working…</p>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {saved === null && <p role="alert" className="text-sm text-danger">The saved report could not be read. You can still preview a file.</p>}
        {preview ? (
          <div className="space-y-3 rounded-control bg-surface-2 p-3">
            <p className="text-sm font-medium">Preview · {preview.posts.length.toLocaleString()} rows</p>
            <p className="text-xs leading-relaxed text-ink-soft">Saving keeps all rows, including dates, short captions or post labels, and counts. The widget, paired devices and room backups can include the saved report. The CSV stays on this device.</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" disabled={busy || !saved} onClick={() => void persist()}>{saved?.version ? 'Replace saved report' : 'Save in MyRoom'}</Button>
              <Button size="sm" disabled={busy} onClick={() => { setPreview(undefined); setError('') }}>Discard preview</Button>
            </div>
          </div>
        ) : saved?.version && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-soft">
            {saved.posts === null ? 'Invalid saved report. Choose another CSV.' : 'Saved ' + new Date(saved.version).toLocaleString()}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void persist()}><Trash2 className="size-4" /> Remove report</Button>
          </div>
        )}
      </Panel>
      {posts && <Report key={preview?.opened ?? saved?.version} posts={posts} />}
    </div>
  )
}

export function InstagramWidget() {
  const storage = useStorage()
  const report = useWidgetValue(() => readReport(storage).catch(() => null), [storage])
  if (report === undefined) return <span className="text-xs text-ink-soft">Loading report…</span>
  if (!report || report.posts === null) return <span className="text-xs text-ink-soft">Couldn’t read this report</span>
  if (!report.posts) return <span className="text-xs text-ink-soft">Open to preview an Instagram CSV</span>
  const { totals, interactions } = summarize(report.posts)
  const key = measures.find((measure) => totals[measure] !== undefined)
  return (
    <span className="block space-y-1 text-xs text-ink-soft">
      <span className="block">{report.posts.length.toLocaleString()} saved rows</span>
      {key && <span className="block font-semibold tabular-nums text-ink">{number(totals[key])} {labels[key].toLowerCase()}</span>}
      {interactions !== undefined && <span className="block tabular-nums">{number(interactions)} interactions</span>}
    </span>
  )
}
