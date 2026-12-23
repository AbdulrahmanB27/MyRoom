import { useState } from 'react'
import { addDays, daysBetween, formatShortDate, todayKey } from '@/core/utils/dates'
import { BarChart, bucketDays, byWeekday, formatNumber, RangePicker, RankList, Section, Stats, StatTile } from '@/design/charts'
import { Panel, ProgressBar, Select } from '@/design/components'
import { palette } from './catalog'
import { byDay, summarizeList } from './listStats'
import type { ListDefinition } from './schema'
import type { Entry } from './service'

const round = (value: number) => formatNumber(Math.round(value * 10) / 10)

function Timeline({ entries, definition, dates }: { entries: Entry[]; definition: ListDefinition; dates: ListDefinition['fields'] }) {
  const accent = palette[definition.accent]
  const [date, setDate] = useState(dates[0].key)
  const [figure, setFigure] = useState('')
  const [days, setDays] = useState(90)
  const numbers = definition.fields.filter((field) => field.type === 'number')
  const by = dates.some((field) => field.key === date) ? date : dates[0].key
  const values = byDay(entries, by, figure || undefined)
  const known = Object.keys(values).sort()
  const today = todayKey()
  const from = days ? addDays(today, 1 - days) : known[0] ?? today
  // Everything can reach past today: a date field may hold a plan.
  const to = days ? today : [today, known.at(-1) ?? today].sort()[1]
  const inRange = known.filter((day) => day >= from && day <= to)
  const total = inRange.reduce((sum, day) => sum + values[day], 0)
  const latest = known.filter((day) => day <= today).at(-1)
  const label = figure ? numbers.find((field) => field.key === figure)!.label : 'Entries'
  return (
    <Section title="Over time" action={<RangePicker days={[30, 90, 365, 0]} value={days} onChange={setDays} accent={accent} />}>
      {(dates.length > 1 || numbers.length > 0) && <div className="flex flex-wrap gap-2">
        {numbers.length > 0 && <Select aria-label="Figure" value={figure} onChange={(event) => setFigure(event.target.value)}>
          <option value="">Entries</option>
          {numbers.map((field) => <option key={field.key} value={field.key}>{field.label}</option>)}
        </Select>}
        {dates.length > 1 && <Select aria-label="Date used" value={by} onChange={(event) => setDate(event.target.value)}>
          {dates.map((field) => <option key={field.key} value={field.key}>by {field.label}</option>)}
        </Select>}
      </div>}
      <Stats>
        <StatTile label={label} value={round(total)} />
        <StatTile label="Days" value={inRange.length} />
        {latest && <StatTile label="Most recent" value={formatShortDate(latest)} hint={daysBetween(latest, today) === 0 ? 'today' : `${daysBetween(latest, today)} days ago`} />}
      </Stats>
      {inRange.length ? <>
        <BarChart label={label + ' over time'} accent={accent} height={130} labels="max" data={bucketDays(values, from, to)} />
        <h4 className="text-sm font-medium">By weekday</h4>
        <BarChart label={label + ' by weekday'} accent={accent} height={96} labels="max" data={byWeekday(inRange.map((day) => [day, values[day]] as const))} />
      </> : <p className="text-sm text-ink-soft">Nothing dated in this period.</p>}
    </Section>
  )
}

export function ListReport({ definition, entries }: { definition: ListDefinition; entries: Entry[] }) {
  const accent = palette[definition.accent]
  const { numbers, checks, dates } = summarizeList(entries, definition)
  if (!entries.length) return <Panel className="text-sm text-ink-soft">Add an entry to see its stats here.</Panel>
  return (
    <div className="space-y-4">
      <Section title="At a glance">
        <Stats>
          <StatTile label="Entries" value={entries.length} />
          {numbers.length === 1 && <>
            <StatTile label={numbers[0].field.label + ', total'} value={round(numbers[0].total)} />
            <StatTile label="Average" value={round(numbers[0].average)} />
            <StatTile label="Highest" value={round(numbers[0].highest)} />
          </>}
        </Stats>
        {checks.map(({ field, done }) => (
          <div key={field.key} className="space-y-1.5 text-sm">
            <div className="flex justify-between gap-3"><span>{field.label}</span><span className="font-semibold tabular-nums">{done} of {entries.length}</span></div>
            <ProgressBar value={done} max={entries.length} accent={accent} label={field.label} />
          </div>
        ))}
      </Section>
      {dates.length > 0 && <Timeline entries={entries} definition={definition} dates={dates} />}
      {numbers.map(({ field, total, average, highest }) => (
        <Section key={field.key} title={field.label}>
          {numbers.length > 1 && <Stats>
            <StatTile label="Total" value={round(total)} /><StatTile label="Average" value={round(average)} /><StatTile label="Highest" value={round(highest)} />
          </Stats>}
          <RankList label={'Entries by ' + field.label} accent={accent} limit={6} rows={entries.flatMap((entry) => {
            const value = entry.values[field.key]
            return typeof value === 'number' ? [{ key: entry.id, name: entry.title, value }] : []
          }).sort((a, b) => b.value - a.value)} />
        </Section>
      ))}
    </div>
  )
}
