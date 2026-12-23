import { useEffect, useState } from 'react'
import { addDays, daysBetween, formatShortDate, todayKey } from '@/core/utils/dates'
import { BarChart, bucketDays, byWeekday, formatNumber, Heatmap, RangePicker, RankList, Section, SegmentedBar, Stats, StatTile } from '@/design/charts'
import { Panel, SearchInput, SegmentedControl, Select, Tabs, Tag } from '@/design/components'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { duration, percent } from './statsFormat'
import { ChannelPicker, Compare, FollowButton, History, ReportStatus, WidgetFigures } from './statsUi'
import { twitchClips, twitchLogin, twitchReader, twitchReport, type Read, type TwitchReport, type Video, type VideoKind } from './twitchStats'
import { useOnline } from './useOnline'
import { useReport } from './useReport'
import { useWatchlist, useWatchWidget } from './useWatchlist'
import { watchCollections, watchlist, type Figures } from './watchlist'

const accent = 'var(--color-goals)'
const figures = [{ key: 'followers', label: 'Followers' }]
const ranges = [7, 30, 90, 180] as const
type Page = 'overview' | 'broadcasts' | 'clips' | 'audience' | 'compare'

const within = (videos: Video[], from: string, to: string) => videos.filter((video) => video.day >= from && video.day <= to)
const sum = (rows: number[]) => rows.reduce((total, value) => total + value, 0)
const publicFigures = (report: TwitchReport): Figures => report.followers === null ? {} : { followers: report.followers }

/** New followers across a range, or undefined where Twitch's list doesn't reach back that far. */
function gained(report: TwitchReport, from: string, to: string) {
  const { audience } = report
  if (!audience || audience.since > from) return
  return sum(Object.entries(audience.days).filter(([day]) => day >= from && day <= to).map(([, value]) => value))
}

function Overview({ report }: { report: TwitchReport }) {
  const [days, setDays] = useState(30)
  const [metric, setMetric] = useState<'followers' | 'hours' | 'views'>('hours')
  const today = todayKey()
  const from = addDays(today, 1 - days)
  const streams = report.videos?.filter((video) => video.kind === 'archive')
  const now = streams && within(streams, from, today)
  const fresh = gained(report, from, today)
  const earlier = gained(report, addDays(from, -days), addDays(from, -1))
  const values: Record<string, number> = {}
  const options = [
    ...(now ? [{ value: 'hours' as const, label: 'Hours' }, { value: 'views' as const, label: 'Views' }] : []),
    ...(fresh !== undefined ? [{ value: 'followers' as const, label: 'New followers' }] : []),
  ]
  const shown = options.some((option) => option.value === metric) ? metric : options[0]?.value
  if (shown === 'followers') Object.assign(values, report.audience?.days)
  else for (const video of now ?? []) values[video.day] = (values[video.day] ?? 0) + (shown === 'hours' ? video.minutes / 60 : video.views)
  const { live, subscriptions } = report
  return (
    <>
      {live && (
        <Panel className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-xs font-medium text-danger"><span className="size-2 rounded-full bg-danger" /> Live for {duration((Date.now() - Date.parse(live.startedAt)) / 60_000)}</p>
            <p className="mt-1 text-sm font-medium wrap-anywhere">{live.title}</p>
            <p className="text-xs text-ink-soft">{live.game}</p>
          </div>
          <StatTile label="Watching now" value={live.viewers} />
        </Panel>
      )}
      <Section title="At a glance" action={<RangePicker days={ranges} value={days} onChange={setDays} accent={accent} />}
        note={now ? 'Twitch deletes past broadcasts after 7 to 60 days, depending on the channel, so longer periods can be missing older ones.' : undefined}>
        <Stats>
          <StatTile label="Followers" value={report.followers ?? '—'} />
          {fresh !== undefined && <StatTile label="New followers" value={fresh}
            delta={earlier === undefined ? undefined : { value: fresh - earlier, period: `vs previous ${days} days` }} />}
          {subscriptions && <StatTile label="Subscribers" value={subscriptions.total} hint={formatNumber(subscriptions.points) + ' points'} />}
          {now && <>
            <StatTile label="Broadcasts" value={now.length} />
            <StatTile label="Time streamed" value={duration(sum(now.map((video) => video.minutes)))} />
            <StatTile label="Views per broadcast" value={now.length ? Math.round(sum(now.map((video) => video.views)) / now.length) : '—'} />
          </>}
        </Stats>
        {shown && <>
          <SegmentedControl aria-label="Chart" activation="auto" accent={accent} value={shown} onChange={setMetric} options={options} className="max-w-full overflow-x-auto [scrollbar-width:none]" />
          <BarChart data={bucketDays(values, from, today)} accent={accent} height={140} labels="max"
            label={`${shown === 'hours' ? 'Hours streamed' : shown === 'views' ? 'Broadcast views' : 'New followers'}, last ${days} days`}
            format={shown === 'hours' ? (value) => duration(value * 60) : undefined} />
        </>}
      </Section>
      {report.schedule.length > 0 && (
        <Section title="Coming up">
          <ul className="divide-y divide-line text-sm">
            {report.schedule.slice(0, 6).map((slot) => (
              <li key={slot.id} className="flex flex-wrap justify-between gap-x-3 py-2">
                <span className="min-w-0 wrap-anywhere">{slot.title || 'Stream'}{slot.category && <span className="text-ink-soft"> · {slot.category}</span>}</span>
                <span className="text-ink-soft">{new Date(slot.start).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  )
}

const kinds: { value: VideoKind; label: string }[] = [
  { value: 'archive', label: 'Broadcasts' }, { value: 'highlight', label: 'Highlights' }, { value: 'upload', label: 'Uploads' },
]
const orders = {
  newest: { label: 'Newest first', of: () => 0 },
  views: { label: 'Most viewed', of: (video: Video) => video.views },
  pace: { label: 'Most views per hour', of: (video: Video) => video.minutes ? video.views / video.minutes : 0 },
  longest: { label: 'Longest', of: (video: Video) => video.minutes },
}

function hourName(hour: number) {
  return new Date(2024, 0, 1, hour).toLocaleTimeString([], { hour: 'numeric' })
}

function Broadcasts({ videos }: { videos: Video[] | null }) {
  const [kind, setKind] = useState<VideoKind>('archive')
  const [order, setOrder] = useState<keyof typeof orders>('newest')
  const [search, setSearch] = useState('')
  const [by, setBy] = useState<'hours' | 'views'>('hours')
  if (!videos) return <Panel className="text-sm text-ink-soft">Twitch didn’t return this channel’s videos. Try Refresh.</Panel>
  const rows = videos.filter((video) => video.kind === kind)
  const needle = search.trim().toLowerCase()
  const found = rows.filter((video) => video.title.toLowerCase().includes(needle))
  if (order !== 'newest') found.sort((a, b) => orders[order].of(b) - orders[order].of(a))
  const recent = rows.slice(0, 20).reverse()
  const streamDays: Record<string, number> = {}
  for (const video of rows) streamDays[video.day] = (streamDays[video.day] ?? 0) + video.minutes / 60
  const hours = Array.from({ length: 24 }, (_, hour) => {
    const at = rows.filter((video) => video.hour === hour)
    return { key: String(hour), label: hourName(hour), value: at.length ? sum(at.map((video) => video.views)) / at.length : 0, name: hourName(hour), count: at.length }
  })
  // One lucky broadcast is not a pattern.
  const best = hours.filter((hour) => hour.count > 2).sort((a, b) => b.value - a.value)[0]
  return (
    <>
      <SegmentedControl aria-label="Kind of video" activation="auto" accent={accent} value={kind} className="max-w-full overflow-x-auto [scrollbar-width:none]"
        onChange={setKind}
        options={kinds.map((option) => ({ ...option, label: `${option.label} ${videos.filter((video) => video.kind === option.value).length}` }))} />
      {!rows.length ? <Panel className="text-sm text-ink-soft">None on Twitch right now.</Panel> : <>
        {recent.length > 1 && (
          <Section title={`Views, latest ${recent.length}`}>
            <BarChart accent={accent} height={140} labels="max" label="Views by video, oldest first"
              data={recent.map((video) => ({ key: video.id, label: video.day.slice(5).replace('-', '/'), name: `${video.title}, ${formatShortDate(video.day)}`, value: video.views }))} />
          </Section>
        )}
        {kind === 'archive' && rows.length > 1 && (
          <Section title="When you get watched" action={
            <SegmentedControl aria-label="Weekday figure" activation="auto" accent={accent} value={by} onChange={setBy}
              options={[{ value: 'hours', label: 'Hours streamed' }, { value: 'views', label: 'Average views' }]} />
          } note={best?.value > 0 ? `Broadcasts started around ${best.name} average the most views: ${formatNumber(best.value)}. Times are this PC’s.` : undefined}>
            <BarChart accent={accent} height={120} labels="max" separate={by === 'views'} label={by === 'hours' ? 'Hours streamed by weekday' : 'Average views by weekday'}
              format={by === 'hours' ? (value) => duration(value * 60) : undefined}
              data={byWeekday(rows.map((video) => [video.day, by === 'hours' ? video.minutes / 60 : video.views] as const), by === 'views')} />
            <h4 className="text-sm font-medium">Average views by start time</h4>
            <BarChart accent={accent} height={104} labels="max" separate label="Average views by start time" data={hours} />
            <h4 className="text-sm font-medium">Days streamed</h4>
            <Heatmap values={streamDays} accent={accent} weeks={13} label="Hours streamed per day" format={(value, day) => `${formatShortDate(day)}: ${value ? duration(value * 60) : 'no broadcast kept'}`} />
          </Section>
        )}
        <Section title="Videos" action={
          <Select aria-label="Sort videos" value={order} onChange={(event) => setOrder(event.target.value as keyof typeof orders)}>
            {Object.entries(orders).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </Select>
        }>
          {rows.length > 8 && <SearchInput aria-label="Find a video" placeholder="Find a video…" value={search} onChange={(event) => setSearch(event.target.value)} />}
          <RankList key={kind + order} accent={accent} limit={15} label="Videos" rows={found.map((video) => ({
            key: video.id, name: video.title, value: video.views,
            detail: `${formatShortDate(video.day)} · ${duration(video.minutes)}${video.minutes >= 10 ? ` · ${formatNumber(video.views / video.minutes * 60)} views per hour` : ''}`,
          }))} />
          {!found.length && <p className="text-sm text-ink-soft">No video matches.</p>}
        </Section>
      </>}
    </>
  )
}

function Clips({ report, account, read }: { report: TwitchReport; account: string; read: Read }) {
  const [days, setDays] = useState(30)
  const { value: clips, ...state } = useReport(`twitch/${account}/clips/${report.id}/${days}`, () => twitchClips(report.id, days, read))
  const creators = new Map<string, number>()
  for (const clip of clips ?? []) creators.set(clip.creator, (creators.get(clip.creator) ?? 0) + 1)
  const made: Record<string, number> = {}
  for (const clip of clips ?? []) made[clip.day] = (made[clip.day] ?? 0) + 1
  const today = todayKey()
  return (
    <Section title="Top clips" action={<RangePicker days={[7, 30, 90, 0]} value={days} onChange={setDays} accent={accent} />}
      note={clips?.length === 100 ? 'The 100 most viewed clips are counted.' : undefined}>
      <ReportStatus {...state} what="clips" />
      {clips && (clips.length ? <>
        <Stats>
          <StatTile label="Clips" value={clips.length === 100 ? '100+' : clips.length} />
          <StatTile label="Clip views" value={sum(clips.map((clip) => clip.views))} />
          <StatTile label="People clipping" value={creators.size} />
        </Stats>
        {days > 0 && <BarChart label={`Clips made, last ${days} days`} accent={accent} height={104} labels="max" data={bucketDays(made, addDays(today, 1 - days), today)} />}
        <RankList accent={accent} limit={10} label="Top clips" rows={clips.map((clip) => ({
          key: clip.id, name: clip.title, value: clip.views, detail: `${formatShortDate(clip.day)} · ${Math.round(clip.seconds)}s · clipped by ${clip.creator}`,
        }))} />
        {creators.size > 1 && <>
          <h4 className="text-sm font-medium">Who clips the most</h4>
          <RankList accent={accent} limit={5} label="Clips by person" rows={[...creators].sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ key: name, name, value }))} />
        </>}
      </> : <p className="text-sm text-ink-soft">No clips in this period.</p>)}
    </Section>
  )
}

function Audience({ report }: { report: TwitchReport }) {
  const [days, setDays] = useState(90)
  const { audience, subscriptions } = report
  const today = todayKey()
  const oldest = audience?.since || report.joined || addDays(today, -179)
  const from = [addDays(today, 1 - days), oldest].sort()[1]
  const span = daysBetween(from, today) + 1
  const total = audience ? sum(Object.entries(audience.days).filter(([day]) => day >= from).map(([, value]) => value)) : 0
  return (
    <>
      <Section title="New followers" action={<RangePicker days={ranges} value={days} onChange={setDays} accent={accent} />}
        note={audience ? `Counts people who still follow you.${audience.since > addDays(today, 1 - days) ? ` Twitch’s list was read back to ${formatShortDate(audience.since)}.` : ''}` : undefined}>
        {audience ? <>
          <Stats>
            <StatTile label={`Last ${span} days`} value={total} />
            <StatTile label="Per day" value={total / span} />
          </Stats>
          <BarChart label={`New followers, last ${span} days`} accent={accent} height={140} labels="max" data={bucketDays(audience.days, from, today)} />
          <h4 className="text-sm font-medium">By weekday</h4>
          <BarChart label="New followers by weekday" accent={accent} height={104} labels="max"
            data={byWeekday(Object.entries(audience.days).filter(([day]) => day >= from))} />
        </> : <p className="text-sm text-ink-soft">Twitch didn’t return your follower list. Disconnect and sign in again in Settings → Online services to renew the permission.</p>}
      </Section>
      <Section title="Subscriptions" note={subscriptions && subscriptions.counted < subscriptions.total ? `The split covers the first ${formatNumber(subscriptions.counted)}.` : undefined}>
        {subscriptions ? <>
          <Stats>
            <StatTile label="Subscribers" value={subscriptions.total} />
            <StatTile label="Subscriber points" value={subscriptions.points} />
            {subscriptions.counted > 0 && <StatTile label="Gifted" value={subscriptions.gifted} hint={percent(subscriptions.gifted / subscriptions.counted, 0) + ' of subscribers'} />}
          </Stats>
          {subscriptions.counted > 0 && <SegmentedBar label="Subscribers by tier" segments={subscriptions.tiers.map(({ tier, count }) => ({ key: tier, label: `${tier} (${count})`, value: count }))} />}
        </> : <p className="text-sm text-ink-soft">Twitch didn’t return subscriptions. They need an Affiliate or Partner channel.</p>}
      </Section>
    </>
  )
}

function Reports({ account }: { account: string }) {
  const storage = useStorage()
  const { tracked } = useWatchlist('twitch')
  const [login, setLogin] = useState('')
  const [page, setPage] = useState<Page>('overview')
  const read = twitchReader(account)
  const { value: report, ...state } = useReport(`twitch/${account}/${login}`, () => twitchReport(login, read), (loaded) => {
    void watchlist(storage, watchCollections.twitch).record([{ key: loaded.login, name: loaded.name, values: publicFigures(loaded) }]).catch(() => undefined)
  })
  const own = login === ''
  const [ownKey, setOwnKey] = useState('')
  useEffect(() => { if (own && report) setOwnKey(report.login) }, [own, report])
  const item = report && tracked.find((channel) => channel.key === report.login)
  const pages: { id: Page; label: string }[] = [
    { id: 'overview', label: 'Overview' }, { id: 'broadcasts', label: 'Broadcasts' }, { id: 'clips', label: 'Clips' },
    ...(own ? [{ id: 'audience' as const, label: 'Audience' }] : []), { id: 'compare', label: 'Compare' },
  ]
  const shown = pages.some(({ id }) => id === page) ? page : 'overview'
  return (
    <div className="space-y-4">
      <ChannelPicker own ownKey={ownKey} tracked={tracked} value={login} onChange={setLogin} accent={accent} placeholder="Twitch login name" lookup={twitchLogin} />
      <ReportStatus {...state} what="channel" />
      {report && <>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold wrap-anywhere">{report.name}</h2>
            <p className="text-xs text-ink-soft">{['@' + report.login, report.category, report.joined && 'since ' + report.joined.slice(0, 4)].filter(Boolean).join(' · ')}</p>
            {report.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{report.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}</div>}
          </div>
          <FollowButton provider="twitch" id={report.login} name={report.name} values={publicFigures(report)} tracked={tracked} />
        </div>
        <Tabs items={pages} activeId={shown} onSelect={(id) => setPage(id as Page)} accent={accent} />
        {shown === 'overview' && <><Overview report={report} />{item && <History item={item} figures={figures} accent={accent} />}</>}
        {shown === 'broadcasts' && <Broadcasts videos={report.videos} />}
        {shown === 'clips' && <Clips report={report} account={account} read={read} />}
        {shown === 'audience' && <Audience report={report} />}
        {shown === 'compare' && <Compare tracked={tracked} figures={figures} accent={accent} noun="channels" onOpen={(key) => { setLogin(key === ownKey ? '' : key); setPage('overview') }} />}
      </>}
    </div>
  )
}

export function TwitchView() {
  const { status, revision } = useOnline()
  const connection = status?.providers.twitch
  if (status === undefined) return <p role="status">Checking connection…</p>
  if (!status?.enabled || !connection?.connected) {
    return <Panel>Open Settings → Online services in MyRoom for Windows and connect Twitch to load channel stats.</Panel>
  }
  return <Reports key={revision} account={connection.account} />
}

export function TwitchWidget() {
  const tracked = useWatchWidget('twitch')
  const first = tracked?.[0]
  const last = first?.samples.at(-1)
  if (!first || last?.values.followers === undefined) return <span className="text-xs text-ink-soft">Open for channel stats. Follow a channel to keep it here.</span>
  return <WidgetFigures name={first.name} accent={accent} rows={[['Followers', formatNumber(last.values.followers)]]}
    trend={first.samples.slice(-30).flatMap((sample) => sample.values.followers ?? [])} note={formatShortDate(last.day)} />
}
