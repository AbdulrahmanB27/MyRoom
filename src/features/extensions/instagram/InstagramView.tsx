import { useMemo, useRef, useState } from 'react'
import { Download, FileSpreadsheet, Trash2 } from 'lucide-react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useWidgetValue } from '@/core/hooks/useWidgetValue'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { downloadCsv, toCsv } from '@/core/utils/csv'
import { addDays, daysBetween, formatShortDate } from '@/core/utils/dates'
import { BarChart, bucketDays, byWeekday, Heatmap, RangePicker, RankList, Section, SegmentedBar, StatTile } from '@/design/charts'
import { Button, DateField, Panel, SearchInput, SegmentedControl, Select } from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { breakdown, labels, measures, rateOf, readInsights, summarize, template, type Measure, type Post } from './insights'
import { readReport, saveReport } from './storage'

const accent = 'var(--color-calendar)'
const number = (value?: number) => value === undefined ? '—' : value.toLocaleString()
const percent = (value?: number) => value === undefined ? '—' : value.toLocaleString(undefined, { style: 'percent', maximumFractionDigits: 2 })

type Ranking = Measure | 'rate'
type Grouping = 'post' | 'auto' | 'weekday'
const rankName = (key: Ranking) => key === 'rate' ? 'Engagement rate' : labels[key]

function Performance({ posts }: { posts: Post[] }) {
  const [measure, setMeasure] = useState<Ranking>()
  const [grouping, setGrouping] = useState<Grouping>('auto')
  const [search, setSearch] = useState('')
  const value = (post: Post, key: Ranking) => key === 'rate' ? rateOf(post) : post.counts[key]
  const options: Ranking[] = [...measures, 'rate' as const].filter((key) => posts.some((post) => value(post, key) !== undefined))
  const by = measure && options.includes(measure) ? measure : options[0]
  const format = by === 'rate' ? percent : (n: number) => number(Math.round(n))
  const known = posts.flatMap((post) => {
    const amount = value(post, by)
    return amount === undefined ? [] : [{ post, amount }]
  })
  const from = known[0]?.post.day ?? ''
  const to = known.at(-1)?.post.day ?? ''
  const days: Record<string, number> = {}
  const posted: Record<string, number> = {}
  for (const { post, amount } of known) days[post.day] = (days[post.day] ?? 0) + amount
  for (const { day } of posts) posted[day] = (posted[day] ?? 0) + 1
  // Rates don't add up: by date they are shown row by row, and averaged by weekday.
  const shape = by === 'rate' && grouping === 'auto' ? 'post' : grouping
  const data = shape === 'auto' ? bucketDays(days, from, to)
    : shape === 'weekday' ? byWeekday(known.map(({ post, amount }) => [post.day, amount] as const), true)
      : known.slice(-24).map(({ post, amount }, i) => ({ key: String(i), label: post.day.slice(5).replace('-', '/'), name: `${post.title}, ${formatShortDate(post.day)}`, value: amount }))
  const best = shape === 'weekday' && data.reduce((top, day) => day.value > top.value ? day : top)
  const needle = search.trim().toLowerCase()
  const ranked = known.filter(({ post }) => post.title.toLowerCase().includes(needle)).sort((a, b) => b.amount - a.amount)
  const last = posts[posts.length - 1].day
  return (
    <>
      <Section title="Performance" action={
        <Select aria-label="Measure" value={by} onChange={(e) => setMeasure(e.target.value as Ranking)}>
          {options.map((key) => <option key={key} value={key}>{rankName(key)}</option>)}
        </Select>
      } note={best ? best.value > 0 && `Posts on ${best.name} average the most: ${format(best.value)}.`
        : shape === 'post' && known.length > 24 ? 'The latest 24 rows.' : undefined}>
        <SegmentedControl aria-label="Group by" activation="auto" accent={accent} value={shape} onChange={setGrouping} options={[
          ...(by === 'rate' ? [] : [{ value: 'auto' as const, label: 'Over time' }]), { value: 'post', label: 'Each post' }, { value: 'weekday', label: 'Weekday average' },
        ]} />
        {data.length > 1 ? <BarChart data={data} label={rankName(by)} height={140} labels="max" separate={by === 'rate' || shape === 'weekday'} accent={accent} format={format} />
          : <p className="text-sm text-ink-soft">One date so far. Import more posts to see a trend.</p>}
        <h4 className="text-sm font-medium">Posting days</h4>
        <Heatmap label="Posts per day" accent={accent} values={posted} end={last}
          format={(count, day) => `${formatShortDate(day)}: ${count || 'no'} ${count === 1 ? 'post' : 'posts'}`} />
      </Section>
      <Section title={'Posts by ' + rankName(by).toLowerCase()}>
        {known.length > 8 && <SearchInput aria-label="Find a post" placeholder="Find a post…" value={search} onChange={(e) => setSearch(e.target.value)} />}
        {ranked.length ? <RankList key={by} label="Posts" accent={accent} limit={8} format={format} rows={ranked.slice(0, 200).map(({ post, amount }, i) => ({
          key: String(i), name: post.title, value: amount,
          detail: [formatShortDate(post.day), ...measures.filter((key) => key !== by && post.counts[key] !== undefined).slice(0, 4).map((key) => `${number(post.counts[key])} ${labels[key].toLowerCase()}`)].join(' · '),
        }))} /> : <p className="text-sm text-ink-soft">No post matches.</p>}
        {ranked.length > 200 && <p className="text-xs text-ink-soft">The top 200 are listed. Search or narrow the dates for others.</p>}
      </Section>
    </>
  )
}

function Report({ posts }: { posts: Post[] }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const { selected, totals, available, interactions, engagementRate, ratedRows } = useMemo(
    () => summarize(posts, from, to), [posts, from, to],
  )
  // Presets count back from the report's last post: an export is a snapshot, so today may be long after it.
  const last = useMemo(() => posts.reduce((day, post) => post.day > day ? post.day : day, ''), [posts])
  const start = from || posts.reduce((day, post) => post.day < day ? post.day : day, last)
  const span = daysBetween(start, to || last) + 1
  const earlier = useMemo(() => from ? summarize(posts, addDays(from, -span), addDays(from, -1)) : undefined, [posts, from, span])
  const preset = !from && !to ? 0 : from && to === last ? span : -1
  function choose(days: number) {
    setFrom(days ? addDays(last, 1 - days) : '')
    setTo(days ? last : '')
  }
  const delta = (value?: number, before?: number) => earlier?.selected.length && value !== undefined && before !== undefined
    ? { value: value - before, period: `vs previous ${span} days` } : undefined
  const segments = breakdown.map((key) => ({ key, label: labels[key], value: totals[key] ?? 0 }))
  const coverage = (key: Measure) => available[key] === selected.length ? undefined : (available[key] ?? 0) + ' of ' + selected.length + ' rows'
  return (
    <>
      <Panel className="space-y-4">
        <RangePicker days={[7, 30, 90, 365, 0]} value={preset} onChange={choose} accent={accent} />
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-32 flex-1 space-y-1">
            <div className="text-xs text-ink-soft">From</div>
            <DateField aria-label="Start of publish date range" value={from} onChange={setFrom} max={to || undefined} clearable placeholder="First date" />
          </div>
          <div className="min-w-32 flex-1 space-y-1">
            <div className="text-xs text-ink-soft">Through</div>
            <DateField aria-label="End of publish date range" value={to} onChange={setTo} min={from || undefined} clearable placeholder="Last date" />
          </div>
        </div>
        {selected.length ? <>
          <p className="text-xs text-ink-soft">{selected.length.toLocaleString()} of {posts.length.toLocaleString()} rows · {formatShortDate(selected[0].day)} – {formatShortDate(selected.at(-1)!.day)}</p>
          <div className="grid grid-cols-2 gap-5 border-t border-line pt-4 md:grid-cols-3">
            {(['reach', 'views', 'impressions'] as const).map((key) => totals[key] !== undefined && (
              <StatTile key={key} label={key === 'reach' ? 'Summed reach' : labels[key]} value={number(totals[key])} hint={coverage(key)} delta={delta(totals[key], earlier?.totals[key])} />
            ))}
            <StatTile label="Posts" value={number(selected.length)} delta={delta(selected.length, earlier?.selected.length)} />
            <StatTile label="Interactions" value={number(interactions)} hint="Reported actions" delta={delta(interactions, earlier?.interactions)} />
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
            {breakdown.map((key) => <StatTile key={key} label={labels[key]} value={number(totals[key])} hint={coverage(key)}
              delta={earlier?.selected.length && totals[key] !== undefined && earlier.totals[key] !== undefined ? { value: totals[key] - earlier.totals[key], period: 'vs before' } : undefined} />)}
          </div>
          <p className="text-xs text-ink-soft">A dash means the export has no value. Only reported actions count toward totals.</p>
        </Panel>
        <Performance posts={selected} />
        <Button onClick={() => downloadCsv('instagram-posts', toCsv([['Date', 'Post', ...measures.map((key) => labels[key]), 'Engagement rate'],
          ...selected.map((post) => [post.day, post.title, ...measures.map((key) => post.counts[key]), rateOf(post)])]))}>
          <Download className="size-4" /> Download these rows
        </Button>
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
  const [manage, setManage] = useState(false)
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
      setManage(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the change.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {saved?.posts && !preview && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-ink-soft">{saved.posts.length.toLocaleString()} saved rows · {new Date(saved.version!).toLocaleDateString()}</span>
          <Button size="sm" disabled={busy} aria-expanded={manage} onClick={() => setManage(!manage)}>
            <FileSpreadsheet className="size-4" /> {manage ? 'Hide options' : 'Manage CSV'}
          </Button>
        </div>
      )}
      {(!saved?.posts || preview || manage) && <Panel className="space-y-4">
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
          <Button onClick={() => downloadCsv('instagram-insights-example', template)}><Download className="size-4" /> Download example</Button>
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
      </Panel>}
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
