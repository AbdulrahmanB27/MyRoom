import { useEffect, useState } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { formatShortDate } from '@/core/utils/dates'
import { BarChart, bucketDays, byWeekday, formatNumber, RangePicker, RankList, Section, SegmentedBar, Stats, StatTile } from '@/design/charts'
import { Panel, SegmentedControl, Select, Tabs } from '@/design/components'
import { duration, percent } from './statsFormat'
import { ChannelPicker, Compare, FollowButton, History, ReportStatus, WidgetFigures } from './statsUi'
import { useOnline } from './useOnline'
import { useReport } from './useReport'
import { useWatchlist, useWatchWidget } from './useWatchlist'
import { watchCollections, watchlist, type Figures } from './watchlist'
import {
  countryName, shareName, uploadLikeRate, youtubeAnalytics, youtubeChannel, youtubeHandle, youtubeReader,
  type Analytics, type Channel, type DailyMetric, type Day, type Read, type Share, type Upload,
} from './youtubeStats'

const accent = 'var(--color-calendar)'
const figures = [{ key: 'subscribers', label: 'Subscribers' }, { key: 'views', label: 'Views' }, { key: 'videos', label: 'Videos' }]
type Page = 'overview' | 'videos' | 'uploads' | 'reach' | 'compare'

const total = (days: Day[], metric: DailyMetric) => days.reduce((sum, day) => sum + day[metric], 0)
const publicFigures = ({ subscribers, views, videos }: Channel): Figures => ({ ...(subscribers !== null && { subscribers }), views, videos })

const charts = {
  views: { label: 'Views', of: (day: Day) => day.views },
  watch: { label: 'Watch time', of: (day: Day) => day.estimatedMinutesWatched },
  subscribers: { label: 'New subscribers', of: (day: Day) => day.subscribersGained },
  likes: { label: 'Likes', of: (day: Day) => day.likes },
  comments: { label: 'Comments', of: (day: Day) => day.comments },
  shares: { label: 'Shares', of: (day: Day) => day.shares },
}

function Overview({ report, days }: { report: Analytics; days: number }) {
  const [chart, setChart] = useState<keyof typeof charts>('views')
  if (!report.days.length) return <Panel className="text-sm text-ink-soft">YouTube has no report for this period yet.</Panel>
  const { days: now, previous } = report
  const against = (value: number, before: number) => previous.length ? { value: value - before, period: `vs previous ${days} days` } : undefined
  const tile = (label: string, metric: DailyMetric) => {
    const value = total(now, metric)
    return <StatTile key={metric} label={label} value={value} delta={against(value, total(previous, metric))} />
  }
  const minutes = total(now, 'estimatedMinutesWatched')
  const views = total(now, 'views')
  const net = total(now, 'subscribersGained') - total(now, 'subscribersLost')
  const { label, of } = charts[chart]
  const last = now[now.length - 1].day
  const format = chart === 'watch' ? duration : undefined
  return (
    <>
      <Section title="At a glance">
        <Stats>
          {tile('Views', 'views')}
          <StatTile label="Watch time" value={duration(minutes)}
            delta={previous.length ? { value: minutes - total(previous, 'estimatedMinutesWatched'), period: `vs previous ${days} days`, format: (value) => (value < 0 ? '−' : '+') + duration(Math.abs(value)) } : undefined} />
          <StatTile label="Average view" value={views ? `${Math.floor(minutes * 60 / views / 60)}:${String(Math.floor(minutes * 60 / views % 60)).padStart(2, '0')}` : '—'} hint="minutes watched" />
          <StatTile label="Net subscribers" value={net} delta={against(net, total(previous, 'subscribersGained') - total(previous, 'subscribersLost'))}
            hint={`${formatNumber(total(now, 'subscribersGained'))} gained, ${formatNumber(total(now, 'subscribersLost'))} lost`} />
          {tile('Likes', 'likes')}{tile('Comments', 'comments')}{tile('Shares', 'shares')}
        </Stats>
      </Section>
      <Section title="Over time" action={
        <Select aria-label="Chart" value={chart} onChange={(event) => setChart(event.target.value as keyof typeof charts)}>
          {Object.entries(charts).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
        </Select>
      } note={`Days follow Pacific time. The latest one YouTube has reported is ${formatShortDate(last)}.`}>
        <BarChart label={`${label}, last ${days} days`} accent={accent} height={150} labels="max" format={format}
          data={bucketDays(Object.fromEntries(now.map((day) => [day.day, of(day)])), report.from, last)} />
        <h4 className="text-sm font-medium">Average by weekday</h4>
        <BarChart label={`${label}, average by weekday`} accent={accent} height={104} labels="max" separate format={format}
          data={byWeekday(now.map((day) => [day.day, of(day)] as const), true)} />
      </Section>
    </>
  )
}

const videoOrders = {
  views: { label: 'Views', format: formatNumber }, minutes: { label: 'Watch time', format: duration },
  likes: { label: 'Likes', format: formatNumber }, subscribers: { label: 'Subscribers gained', format: formatNumber },
}

function TopVideos({ videos }: { videos: Analytics['videos'] }) {
  const [by, setBy] = useState<keyof typeof videoOrders>('views')
  if (!videos?.length) return <Panel className="text-sm text-ink-soft">{videos ? 'No video was watched in this period.' : 'YouTube didn’t return your top videos. Try Refresh.'}</Panel>
  return (
    <Section title="Top videos" action={
      <Select aria-label="Rank by" value={by} onChange={(event) => setBy(event.target.value as keyof typeof videoOrders)}>
        {Object.entries(videoOrders).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
      </Select>
    } note="Ranked among your 25 most viewed videos of the period.">
      <RankList accent={accent} limit={10} label="Top videos" format={videoOrders[by].format} rows={[...videos].sort((a, b) => b[by] - a[by]).map((video) => ({
        key: video.key, name: video.title, value: video[by],
        detail: `${formatNumber(video.views)} views · ${duration(video.minutes)} watched · ${formatNumber(video.likes)} likes · +${formatNumber(video.subscribers)} subscribers`,
      }))} />
    </Section>
  )
}

function Reach({ report }: { report: Analytics }) {
  const [by, setBy] = useState<'views' | 'minutes'>('views')
  const format = by === 'views' ? formatNumber : duration
  const ranked = (rows: Share[], name: (key: string) => string) => {
    const all = rows.reduce((sum, row) => sum + row[by], 0)
    return [...rows].sort((a, b) => b[by] - a[by]).map((row) => ({
      key: row.key, name: name(row.key), value: row[by], detail: all ? percent(row[by] / all) : undefined,
    }))
  }
  const { traffic, countries, devices, ages } = report
  const groups = new Map<string, number>()
  const genders = new Map<string, number>()
  for (const { group, gender, percent: share } of ages ?? []) {
    groups.set(group, (groups.get(group) ?? 0) + share)
    genders.set(gender, (genders.get(gender) ?? 0) + share)
  }
  const missing = <p className="text-sm text-ink-soft">Not enough data for this period.</p>
  return (
    <>
      <SegmentedControl aria-label="Measure" activation="auto" accent={accent} value={by} onChange={setBy}
        options={[{ value: 'views', label: 'Views' }, { value: 'minutes', label: 'Watch time' }]} />
      <Section title="How people find you">
        {traffic?.length ? <RankList accent={accent} label="Traffic sources" format={format} rows={ranked(traffic, shareName)} /> : missing}
      </Section>
      <Section title="Countries">
        {countries?.length ? <RankList accent={accent} label="Countries" format={format} rows={ranked(countries, countryName)} /> : missing}
      </Section>
      <Section title="Devices">
        {devices?.length ? <SegmentedBar label="Devices" format={format} segments={devices.map((row) => ({ key: row.key, label: shareName(row.key), value: row[by] }))} /> : missing}
      </Section>
      <Section title="Age and gender" note="Signed-in viewers only.">
        {groups.size ? <>
          <BarChart label="Viewers by age" accent={accent} height={112} labels="max" format={(value) => percent(value / 100)}
            summary={[...groups].map(([group, value]) => `${group}: ${percent(value / 100)}`).join(', ')}
            data={[...groups].map(([group, value]) => ({ key: group, label: group, value }))} />
          <SegmentedBar label="Viewers by gender" format={(value) => percent(value / 100)}
            segments={[...genders].map(([key, value]) => ({ key, label: shareName(key), value }))} />
        </> : missing}
      </Section>
    </>
  )
}

const uploadOrders = {
  newest: { label: 'Newest first', of: () => 0 },
  views: { label: 'Most viewed', of: (video: Upload) => video.views },
  likes: { label: 'Best like rate', of: (video: Upload) => video.views && video.likes !== null ? video.likes / video.views : -1 },
  comments: { label: 'Most comments', of: (video: Upload) => video.comments ?? -1 },
}

function Uploads({ uploads }: { uploads: Upload[] | null }) {
  const [order, setOrder] = useState<keyof typeof uploadOrders>('newest')
  if (!uploads?.length) return <Panel className="text-sm text-ink-soft">{uploads ? 'No public uploads.' : 'YouTube didn’t return the uploads. Try Refresh.'}</Panel>
  const rows = order === 'newest' ? uploads : [...uploads].sort((a, b) => uploadOrders[order].of(b) - uploadOrders[order].of(a))
  const views = uploads.reduce((sum, video) => sum + video.views, 0)
  const likes = uploadLikeRate(uploads)
  return (
    <Section title={`Latest ${uploads.length} uploads`} action={
      <Select aria-label="Sort uploads" value={order} onChange={(event) => setOrder(event.target.value as keyof typeof uploadOrders)}>
        {Object.entries(uploadOrders).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
      </Select>
    }>
      <Stats>
        <StatTile label="Views per video" value={Math.round(views / uploads.length)} />
        <StatTile label="Likes per 100 views" value={likes.rate ?? '—'}
          hint={`${likes.included} of ${uploads.length} videos with views and visible likes · ${formatNumber(likes.views)} views`} />
        <StatTile label="Newest" value={formatShortDate(uploads[0].day)} />
      </Stats>
      {uploads.length > 1 && <BarChart label="Views by upload, oldest first" accent={accent} height={140} labels="max"
        data={[...uploads].reverse().map((video) => ({ key: video.id, label: video.day.slice(5).replace('-', '/'), name: `${video.title}, ${formatShortDate(video.day)}`, value: video.views }))} />}
      <RankList key={order} accent={accent} limit={10} label="Uploads" rows={rows.map((video) => ({
        key: video.id, name: video.title, value: video.views,
        detail: [formatShortDate(video.day), video.likes === null ? 'Likes unavailable' : formatNumber(video.likes) + ' likes',
          order === 'likes' && video.likes !== null && video.views > 0 && percent(video.likes / video.views),
          video.comments !== null && formatNumber(video.comments) + ' comments'].filter(Boolean).join(' · '),
      }))} />
    </Section>
  )
}

function OwnReport({ page, account, read }: { page: Page; account: string; read: Read }) {
  const [days, setDays] = useState(28)
  const { value: report, ...state } = useReport(`youtube/${account}/analytics/${days}`, () => youtubeAnalytics(days, read))
  return (
    <>
      <RangePicker days={[7, 28, 90, 365]} value={days} onChange={setDays} accent={accent} />
      <ReportStatus {...state} what="analytics" />
      {report && <>
        {page === 'overview' && <Overview report={report} days={days} />}
        {page === 'videos' && <TopVideos videos={report.videos} />}
        {page === 'reach' && <Reach report={report} />}
      </>}
    </>
  )
}

function Reports({ account, owner }: { account: string; owner: boolean }) {
  const storage = useStorage()
  const { tracked } = useWatchlist('youtube')
  const [picked, setPicked] = useState<string>()
  const [page, setPage] = useState<Page>('overview')
  const read = youtubeReader(account)
  // An API key has no channel of its own: start from the first one followed.
  const handle = picked ?? (owner ? '' : tracked[0]?.key)
  const { value: channel, ...state } = useReport(handle === undefined ? '' : `youtube/${account}/${handle}`, () => youtubeChannel(handle ?? '', read), (loaded) => {
    void watchlist(storage, watchCollections.youtube).record([{ key: loaded.id, name: loaded.name, values: publicFigures(loaded) }]).catch(() => undefined)
  })
  const own = owner && handle === ''
  const [ownKey, setOwnKey] = useState('')
  useEffect(() => { if (own && channel) setOwnKey(channel.id) }, [own, channel])
  const item = channel && tracked.find((row) => row.key === channel.id)
  const pages: { id: Page; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    ...(own ? [{ id: 'videos' as const, label: 'Top videos' }, { id: 'reach' as const, label: 'Audience' }] : []),
    { id: 'uploads', label: 'Uploads' }, { id: 'compare', label: 'Compare' },
  ]
  const shown = pages.some(({ id }) => id === page) ? page : 'overview'
  return (
    <div className="space-y-4">
      <ChannelPicker own={owner} ownKey={ownKey} tracked={tracked} value={handle ?? ''} onChange={setPicked} accent={accent} placeholder="@handle or channel ID" lookup={youtubeHandle} />
      {handle !== undefined && <ReportStatus {...state} what="channel" />}
      {channel && <>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold wrap-anywhere">{channel.name}</h2>
            <p className="text-xs text-ink-soft">{[channel.handle, channel.since && 'since ' + channel.since.slice(0, 4)].filter(Boolean).join(' · ')}</p>
          </div>
          <FollowButton provider="youtube" id={channel.id} name={channel.name} values={publicFigures(channel)} tracked={tracked} />
        </div>
        <Panel><Stats>
          <StatTile label="Subscribers" value={channel.subscribers ?? 'Hidden'} />
          <StatTile label="Channel views" value={channel.views} />
          <StatTile label="Public videos" value={channel.videos} />
        </Stats></Panel>
        <Tabs items={pages} activeId={shown} onSelect={(id) => setPage(id as Page)} accent={accent} />
        {own && (shown === 'overview' || shown === 'videos' || shown === 'reach') && <OwnReport page={shown} account={account} read={read} />}
        {shown === 'overview' && item && <History item={item} figures={figures} accent={accent} />}
        {shown === 'overview' && !own && !item && <Panel className="text-sm text-ink-soft">Follow this channel to chart its growth. See its latest videos under Uploads.</Panel>}
        {shown === 'uploads' && <Uploads uploads={channel.uploads} />}
        {shown === 'compare' && <Compare tracked={tracked} figures={figures} accent={accent} noun="channels" onOpen={(key) => { setPicked(owner && key === ownKey ? '' : key); setPage('overview') }} />}
      </>}
    </div>
  )
}

export function YouTubeView() {
  const { status, revision } = useOnline()
  const connection = status?.providers.youtube
  if (status === undefined) return <p role="status">Checking connection…</p>
  if (!status?.enabled || !connection?.connected) {
    return <Panel>Open Settings → Online services in MyRoom for Windows and connect YouTube to load channel stats.</Panel>
  }
  return <Reports key={revision} account={connection.account} owner={connection.mode !== 'key'} />
}

export function YouTubeWidget() {
  const tracked = useWatchWidget('youtube')
  const first = tracked?.[0]
  const last = first?.samples.at(-1)
  if (!first || !last) return <span className="text-xs text-ink-soft">Open for channel stats. Follow a channel to keep it here.</span>
  const main = last.values.subscribers === undefined ? 'views' : 'subscribers'
  return <WidgetFigures name={first.name} accent={accent} note={formatShortDate(last.day)}
    rows={figures.slice(0, 2).flatMap(({ key, label }): [string, string][] => last.values[key] === undefined ? [] : [[label, formatNumber(last.values[key])]])}
    trend={first.samples.slice(-30).flatMap((sample) => sample.values[main] ?? [])} />
}
