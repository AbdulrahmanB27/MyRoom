import { useState } from 'react'
import { Search } from 'lucide-react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { formatShortDate } from '@/core/utils/dates'
import { formatNumber, localDay, RankList, Section, SegmentedBar, Stats, StatTile } from '@/design/charts'
import { Button, Input, Panel, Select, Tabs } from '@/design/components'
import { creatorGames, gameVotes, publicGame, publicGames, type Experience, type Votes } from './publisherStats'
import { percent } from './statsFormat'
import { Compare, FollowButton, History, ReportStatus, WidgetFigures } from './statsUi'
import { useOnline } from './useOnline'
import { useReport } from './useReport'
import { useWatchlist, useWatchWidget } from './useWatchlist'
import { watchCollections, watchlist, type Figures, type Tracked } from './watchlist'

const accent = 'var(--color-tasks)'
const figures = [{ key: 'visits', label: 'Visits' }, { key: 'playing', label: 'Playing' }, { key: 'favorites', label: 'Favorites' }, { key: 'likes', label: 'Likes' }]
type Game = Experience & { votes?: Votes }
type Page = 'mine' | 'following' | 'compare'

const rating = ({ votes }: Game) => votes && votes.up + votes.down ? votes.up / (votes.up + votes.down) : undefined
const gameFigures = (game: Game): Figures => ({
  visits: game.visits, playing: game.playing, favorites: game.favoritedCount, ...(game.votes && { likes: game.votes.up }),
})
const orders = {
  playing: { label: 'Playing now', of: (game: Game) => game.playing, format: formatNumber },
  visits: { label: 'Visits', of: (game: Game) => game.visits, format: formatNumber },
  favorites: { label: 'Favorites', of: (game: Game) => game.favoritedCount, format: formatNumber },
  rating: { label: 'Like rate', of: (game: Game) => rating(game) ?? 0, format: (value: number) => percent(value) },
}
type Order = keyof typeof orders

async function withVotes(games: Experience[]): Promise<Game[]> {
  const votes = await gameVotes(games.map((game) => game.id)).catch(() => undefined)
  return games.map((game) => ({ ...game, votes: votes?.get(game.id) }))
}

/** Every public game the account owns: ten to a page, up to a hundred. */
async function allMine(account: string) {
  const games = new Map<number, Experience>()
  let next: string | undefined
  for (let page = 0; page < 10; page++) {
    const result = await creatorGames(account, next)
    for (const game of result.games) games.set(game.id, game)
    next = result.next
    if (!next) break
  }
  return { games: await withVotes([...games.values()]), more: !!next }
}

function GameCard({ game, tracked }: { game: Game; tracked: Tracked[] }) {
  const item = tracked.find((row) => row.key === String(game.id))
  const liked = rating(game)
  const genre = game.genre_l1 || game.genre
  return (
    <Panel className="min-w-0 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold wrap-anywhere">{game.name}</h3>
          <p className="text-xs text-ink-soft">{[game.creator.name, genre, game.maxPlayers && game.maxPlayers + ' per server'].filter(Boolean).join(' · ')}</p>
        </div>
        <FollowButton provider="roblox" id={String(game.id)} name={game.name} values={gameFigures(game)} tracked={tracked} />
      </div>
      <Stats>
        <StatTile label="Playing now" value={game.playing} />
        <StatTile label="Visits" value={game.visits} trend={item?.samples.slice(-30).flatMap((sample) => sample.values.visits ?? [])} accent={accent} />
        <StatTile label="Favorites" value={game.favoritedCount} hint={game.visits > 0 ? formatNumber(game.favoritedCount / game.visits * 1000) + ' per 1,000 visits' : undefined} />
        {liked !== undefined && <StatTile label="Like rate" value={percent(liked)} hint={formatNumber(game.votes!.up + game.votes!.down) + (game.votes!.up + game.votes!.down === 1 ? ' vote' : ' votes')} />}
      </Stats>
      {liked !== undefined && <SegmentedBar variant="thin" label="Likes and dislikes" segments={[
        { key: 'up', label: 'Likes', value: game.votes!.up, color: accent }, { key: 'down', label: 'Dislikes', value: game.votes!.down, color: 'var(--color-chart-other)' },
      ]} />}
      {game.updated && <p className="text-xs text-ink-soft">
        Updated {formatShortDate(localDay(game.updated))}{game.created && ` · Created ${new Date(game.created).toLocaleDateString([], { month: 'short', year: 'numeric' })}`} · Universe {game.id}
      </p>}
    </Panel>
  )
}

function Games({ games, tracked, totals }: { games: Game[]; tracked: Tracked[]; totals: string }) {
  const [order, setOrder] = useState<Order>('playing')
  const { label, of, format } = orders[order]
  const rows = [...games].sort((a, b) => of(b) - of(a))
  const sum = (value: (game: Game) => number) => games.reduce((total, game) => total + value(game), 0)
  return (
    <>
      {games.length > 1 && (
        <Section title={totals} action={
          <Select aria-label="Rank games by" value={order} onChange={(event) => setOrder(event.target.value as Order)}>
            {Object.entries(orders).map(([key, option]) => <option key={key} value={key}>{option.label}</option>)}
          </Select>
        }>
          <Stats>
            <StatTile label="Playing now" value={sum(orders.playing.of)} />
            <StatTile label="Visits" value={sum(orders.visits.of)} />
            <StatTile label="Favorites" value={sum(orders.favorites.of)} />
            <StatTile label="Games" value={games.length} />
          </Stats>
          <RankList accent={accent} limit={6} label={'Games by ' + label.toLowerCase()} format={format}
            rows={rows.map((game) => ({ key: String(game.id), name: game.name, value: of(game) }))} />
        </Section>
      )}
      {rows.map((game) => <GameCard key={game.id} game={game} tracked={tracked} />)}
    </>
  )
}

function Experiences({ account }: { account?: string }) {
  const storage = useStorage()
  const { tracked } = useWatchlist('roblox')
  const [page, setPage] = useState<Page>(account ? 'mine' : 'following')
  const [search, setSearch] = useState('')
  const [wanted, setWanted] = useState('')
  const [opened, setOpened] = useState('')
  const record = (games: Game[]) => void watchlist(storage, watchCollections.roblox)
    .record(games.map((game) => ({ key: String(game.id), name: game.name, values: gameFigures(game) }))).catch(() => undefined)
  const found = useReport(wanted && 'roblox/find/' + wanted, async () => (await withVotes([await publicGame(wanted)]))[0], (game) => record([game]))
  const mine = useReport(account && page === 'mine' ? 'roblox/mine/' + account : '', () => allMine(account!), ({ games }) => record(games))
  const ids = tracked.map((item) => item.key)
  const following = useReport(page === 'following' && ids.length ? 'roblox/following/' + ids.join() : '', async () => withVotes(await publicGames(ids)), record)
  const item = tracked.find((row) => row.key === opened) ?? tracked[0]
  return (
    <div className="space-y-4">
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (search.trim()) setWanted(search.trim()) }}>
        <Input aria-label="Roblox experience" className="min-w-0 flex-1" maxLength={1000} value={search}
          onChange={(event) => setSearch(event.target.value)} placeholder="Game link or universe ID" />
        <Button type="submit" disabled={!search.trim()}><Search className="size-4" /> Look up</Button>
      </form>
      {wanted && <>
        <ReportStatus {...found} what="game" />
        {found.value && <GameCard game={found.value} tracked={tracked} />}
      </>}
      <Tabs activeId={page} onSelect={(id) => setPage(id as Page)} accent={accent} items={[
        ...(account ? [{ id: 'mine', label: 'My experiences' }] : []), { id: 'following', label: 'Following' }, { id: 'compare', label: 'Compare' },
      ]} />
      {page === 'mine' && <>
        <ReportStatus {...mine} what="experiences" />
        {mine.value && (mine.value.games.length ? <Games games={mine.value.games} tracked={tracked} totals="All my experiences" />
          : <Panel className="text-sm text-ink-soft">No public games under your own account. Look up a group’s game by its link, then follow it.</Panel>)}
        {mine.value?.more && <p className="text-xs text-ink-soft">Showing the first 100 experiences.</p>}
      </>}
      {page === 'following' && (ids.length ? <>
        {tracked.length > 1 && <Select aria-label="Game to chart" value={item?.key} onChange={(event) => setOpened(event.target.value)}>
          {tracked.map((row) => <option key={row.key} value={row.key}>{row.name}</option>)}
        </Select>}
        {item && <History key={item.key} item={item} figures={figures} accent={accent} />}
        <ReportStatus {...following} what="games you follow" />
        {following.value && <Games games={following.value} tracked={tracked} totals="Games you follow" />}
      </> : <Panel className="text-sm text-ink-soft">Look up a game or open My experiences, then choose Follow. Its visits, players, favorites and likes are charted day by day from then on.</Panel>)}
      {page === 'compare' && <Compare tracked={tracked} figures={figures} accent={accent} noun="games" onOpen={(key) => { setOpened(key); setPage('following') }} />}
    </div>
  )
}

export function RobloxView() {
  const { status, revision } = useOnline()
  if (status === undefined) return <p role="status">Checking connection…</p>
  if (!status?.enabled) return <Panel>Turn on Online services in MyRoom for Windows to look up an experience.</Panel>
  return <Experiences key={revision} account={status.providers.roblox?.account} />
}

export function RobloxWidget() {
  const tracked = useWatchWidget('roblox')
  const last = tracked?.flatMap((item) => item.samples.at(-1) ?? []) ?? []
  if (!tracked?.length || !last.length) return <span className="text-xs text-ink-soft">Open for players, visits and likes. Follow a game to keep it here.</span>
  const sum = (key: string) => last.reduce((total, sample) => total + (sample.values[key] ?? 0), 0)
  return <WidgetFigures name={tracked.length === 1 ? tracked[0].name : tracked.length + ' games'} accent={accent}
    rows={[['Visits', formatNumber(sum('visits'))], ...(last.length === 1 && last[0].values.playing !== undefined
      ? [['Players then', formatNumber(last[0].values.playing)] as [string, string]] : [])]}
    note={(last.length > 1 ? 'Latest check · ' : '') + formatShortDate(last.map((sample) => sample.day).sort().at(-1)!)}
    trend={tracked.length === 1 ? tracked[0].samples.slice(-30).flatMap((sample) => sample.values.visits ?? []) : undefined} />
}
