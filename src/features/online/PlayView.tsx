import { useState } from 'react'
import { formatShortDate } from '@/core/utils/dates'
import { BarChart, formatNumber, RangePicker, RankList, Section, Stats, StatTile } from '@/design/charts'
import { Panel, SegmentedControl, Select } from '@/design/components'
import { playApps, playRates, playSplit, splits, vitals, type DailyRate, type Metric, type PlayApp, type Split } from './publisherStats'
import { percent } from './statsFormat'
import { ReportStatus } from './statsUi'
import { useOnline } from './useOnline'
import { useReport } from './useReport'
import { countryName } from './youtubeStats'

const accent = 'var(--color-habits)'
const rate = (value: number) => percent(value, 2)

type Figure = 'perceived' | 'rate' | 'average' | 'users'
const figures: { value: Figure; label: string }[] = [
  { value: 'perceived', label: 'Seen by users' }, { value: 'average', label: '28-day average' },
  { value: 'rate', label: 'All, with background' }, { value: 'users', label: 'Daily users' },
]

/** At most 31 bars: past a month, each is a week's average. */
function bars(days: DailyRate[], figure: Figure) {
  const size = days.length > 31 ? 7 : 1
  const groups: DailyRate[][] = []
  for (let end = days.length; end > 0; end -= size) groups.unshift(days.slice(Math.max(0, end - size), end))
  return groups.flatMap((group) => {
    const values = group.flatMap((day) => day[figure] ?? [])
    if (!values.length) return []
    const first = group[0].day
    return [{
      key: first, label: first.slice(5).replace('-', '/'), value: values.reduce((sum, value) => sum + value, 0) / values.length,
      name: size === 1 ? formatShortDate(first) : `Week of ${formatShortDate(first)}`,
    }]
  })
}

function Vital({ metric, days }: { metric: Metric; days: DailyRate[] }) {
  const [figure, setFigure] = useState<Figure>('perceived')
  const { label, limit } = vitals[metric]
  const latest = days.at(-1)
  if (!latest) return <Section title={label}><p className="text-sm text-ink-soft">Play has no daily figures for this app yet. It needs enough users each day.</p></Section>
  const average = days.filter((day) => day.average !== null).at(-1)?.average ?? null
  const over = days.filter((day) => day.perceived !== null && day.perceived > limit).length
  const data = bars(days, figure).map((bar) => figure === 'users' ? { ...bar, value: Math.round(bar.value) } : bar)
  return (
    <Section title={label} action={
      <Select aria-label={label + ' figure'} value={figure} onChange={(event) => setFigure(event.target.value as Figure)}>
        {figures.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </Select>
    } note={`Google Play may show an app less when its 28-day average, as seen by users, passes ${rate(limit)}.`}>
      <Stats>
        <StatTile label={'Latest, ' + formatShortDate(latest.day)} value={latest.perceived === null ? '—' : rate(latest.perceived)} hint="of daily users" />
        <StatTile label="28-day average" value={average === null ? '—' : rate(average)}
          hint={average === null ? undefined : <span className={average > limit ? 'font-medium text-danger' : 'text-success'}>{average > limit ? 'Over' : 'Under'} the {rate(limit)} limit</span>} />
        <StatTile label="Days over the limit" value={over} hint={`of ${days.length}`} />
        <StatTile label="Daily users" value={latest.users === null ? '—' : Math.round(latest.users)} />
      </Stats>
      {data.length > 0 && <BarChart label={`${label}, ${figures.find((option) => option.value === figure)?.label.toLowerCase()}`} accent={accent} height={130} labels="max"
        separate format={figure === 'users' ? formatNumber : rate} data={data} />}
    </Section>
  )
}

function Breakdown({ account, app, days }: { account: string; app: PlayApp; days: number }) {
  const [metric, setMetric] = useState<Metric>('crashRate')
  const [split, setSplit] = useState<Split>('versionCode')
  const [by, setBy] = useState<'impact' | 'rate' | 'users'>('impact')
  const { value: rows, ...state } = useReport(`play/${account}/${app.packageName}/${metric}/${split}/${days}`, () => playSplit(account, app, metric, split, days))
  const of = { impact: (row: { rate: number; users: number }) => row.rate * row.users, rate: (row: { rate: number }) => row.rate, users: (row: { users: number }) => row.users }[by]
  return (
    <Section title="Where it happens" action={
      <SegmentedControl aria-label="Vital" activation="auto" accent={accent} value={metric} onChange={setMetric}
        options={(Object.keys(vitals) as Metric[]).map((key) => ({ value: key, label: vitals[key].label }))} />
    } note={by === 'impact' ? 'Most affected puts together how often it happens and how many people use it.' : undefined}>
      <div className="flex flex-wrap gap-2">
        <Select aria-label="Split by" value={split} onChange={(event) => setSplit(event.target.value as Split)}>
          {Object.entries(splits).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </Select>
        <Select aria-label="Order" value={by} onChange={(event) => setBy(event.target.value as typeof by)}>
          <option value="impact">Most affected</option><option value="rate">Highest rate</option><option value="users">Most users</option>
        </Select>
      </div>
      <ReportStatus {...state} what="breakdown" />
      {rows && (rows.length ? <RankList key={split + metric + by} accent={accent} label={`${vitals[metric].label} by ${splits[split].toLowerCase()}`} format={rate}
        rows={[...rows].sort((a, b) => of(b) - of(a)).map((row) => ({
          key: row.key, value: row.rate, name: split === 'countryCode' ? countryName(row.key) : split === 'apiLevel' ? `${row.name} (API ${row.key})`.replace(`${row.key} (API ${row.key})`, 'API ' + row.key) : row.name,
          detail: `about ${formatNumber(Math.round(row.users / days))} users a day${row.rate > vitals[metric].limit ? ' · over the limit' : ''}`,
        }))} /> : <p className="text-sm text-ink-soft">Play has too few users in each group to report this.</p>)}
    </Section>
  )
}

function Vitals({ account, app }: { account: string; app: PlayApp }) {
  const [days, setDays] = useState(28)
  const { value, ...state } = useReport(`play/${account}/${app.packageName}/${days}`, async () => {
    const [crashRate, anrRate] = await Promise.allSettled([playRates(account, app, 'crashRate', days), playRates(account, app, 'anrRate', days)])
    if (crashRate.status === 'rejected' && anrRate.status === 'rejected') throw crashRate.reason
    return { crashRate: crashRate.status === 'fulfilled' ? crashRate.value : null, anrRate: anrRate.status === 'fulfilled' ? anrRate.value : null }
  })
  return (
    <>
      <div><RangePicker days={[7, 28, 90]} value={days} onChange={setDays} accent={accent} /></div>
      <ReportStatus {...state} what="vitals" />
      {value && (Object.keys(vitals) as Metric[]).map((metric) => {
        const rows = value[metric]
        return rows ? <Vital key={metric} metric={metric} days={rows} />
          : <Section key={metric} title={vitals[metric].label}><p className="text-sm text-ink-soft">Play didn’t return this report. Check your access in Play Console.</p></Section>
      })}
      {value && <Breakdown account={account} app={app} days={days} />}
    </>
  )
}

function PlayReport({ account }: { account: string }) {
  const [selected, setSelected] = useState('')
  const { value: apps, ...state } = useReport('play/' + account, () => playApps(account))
  const app = apps?.find((option) => option.packageName === selected) ?? apps?.[0]
  return (
    <div className="space-y-4">
      {!app && <ReportStatus {...state} what="apps" />}
      {apps && (app ? <>
        {apps.length > 1 ? <Select aria-label="Play Console app" value={app.packageName} onChange={(event) => setSelected(event.target.value)}>
          {apps.map((option) => <option key={option.packageName} value={option.packageName}>{option.displayName || option.packageName}</option>)}
        </Select> : <h2 className="text-lg font-semibold wrap-anywhere">{app.displayName || app.packageName}</h2>}
        <Vitals key={app.packageName} account={account} app={app} />
      </> : <Panel className="text-sm text-ink-soft">No apps found. Check that this account can open them in Play Console.</Panel>)}
    </div>
  )
}

export function PlayView() {
  const { status, revision } = useOnline()
  const account = status?.providers.play?.account
  if (status === undefined) return <p role="status">Checking connection…</p>
  if (!status?.enabled || !account) return <Panel>Connect Google Play Console under Settings → Online services in MyRoom for Windows.</Panel>
  return <PlayReport account={account} key={revision} />
}

export function PlayWidget() {
  return <span className="text-xs text-ink-soft">Open for crash and not-responding rates</span>
}
