import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { downloadCsv, toCsv } from '@/core/utils/csv'
import { addDays, formatShortDate } from '@/core/utils/dates'
import { BarChart, bucketDays, byWeekday, formatNumber, Heatmap, RangePicker, RankList, Section, Stats, StatTile } from '@/design/charts'
import { Button, Panel, SegmentedControl, Select } from '@/design/components'
import { training, workoutRows, type ExerciseDay, type GymEntry } from './gym'

const accent = 'var(--color-goals)'
const totals = { volume: 'Volume', sets: 'Sets', workouts: 'Workouts' } as const
type Total = keyof typeof totals
const measures = { oneRep: 'Estimated 1-rep max', heaviest: 'Heaviest set', volume: 'Volume', reps: 'Total reps' } as const
type Measure = keyof typeof measures

export function GymProgress({ rows, today }: { rows: GymEntry[]; today: string }) {
  const data = useMemo(() => training(rows, today), [rows, today])
  const [days, setDays] = useState(90)
  const [total, setTotal] = useState<Total>('volume')
  const [picked, setPicked] = useState('')
  const [measure, setMeasure] = useState<Measure>('oneRep')
  const trained = Object.keys(data.days).sort()
  if (!trained.length) return <Panel className="text-sm text-ink-soft">Log a workout to chart your training here.</Panel>
  const from = days ? addDays(today, 1 - days) : trained[0]
  const now = trained.filter((day) => day >= from)
  const before = days ? trained.filter((day) => day < from && day >= addDays(from, -days)) : []
  const sum = (list: string[], key: Total) => list.reduce((value, day) => value + data.days[day][key], 0)
  const weight = (value: number) => formatNumber(Math.round(value * 10) / 10) + ' ' + data.unit
  // Only compared once there was training to compare with.
  const delta = (key: Total) => before.length
    ? { value: Math.round(sum(now, key) - sum(before, key)), period: `vs previous ${days} days`, ...(key === 'volume' && { format: weight }) } : undefined
  const exercise = data.exercises.find((item) => item.key === picked)
    ?? data.exercises.find((item) => item.days.some((day) => day.heaviest > 0)) ?? data.exercises[0]
  const lifted = exercise.days.some((day) => day.heaviest > 0)
  const by: Measure = lifted ? measure : 'reps'
  const series = exercise.days.filter((day) => day.day >= from && day[by] > 0)
  const best = series.reduce<ExerciseDay | undefined>((top, day) => !top || day[by] > top[by] ? day : top, undefined)
  const unit = by === 'reps' ? formatNumber : weight
  const shown = series.slice(-24)
  return (
    <div className="space-y-4">
      <Section title="Training" action={<RangePicker days={[30, 90, 365, 0]} value={days} onChange={setDays} accent={accent} />}
        note="Volume is weight times reps. Bodyweight sets count as sets but add no volume.">
        <Stats>
          <StatTile label="Workouts" value={sum(now, 'workouts')} delta={delta('workouts')} />
          <StatTile label="Sets" value={sum(now, 'sets')} delta={delta('sets')} />
          <StatTile label="Volume" value={weight(sum(now, 'volume'))} delta={delta('volume')} />
          <StatTile label="Days trained" value={now.length} />
        </Stats>
        <SegmentedControl aria-label="Training chart" activation="auto" accent={accent} value={total} onChange={setTotal}
          options={(Object.keys(totals) as Total[]).map((key) => ({ value: key, label: totals[key] }))} />
        <BarChart label={totals[total] + ' over time'} accent={accent} height={140} labels="max" format={total === 'volume' ? weight : undefined}
          data={bucketDays(Object.fromEntries(now.map((day) => [day, data.days[day][total]])), from, today)} />
        <h4 className="text-sm font-medium">Workouts by weekday</h4>
        <BarChart label="Workouts by weekday" accent={accent} height={96} labels="max" data={byWeekday(now.map((day) => [day, data.days[day].workouts] as const))} />
        <Heatmap label="Sets per day" accent={accent} end={today} values={Object.fromEntries(trained.map((day) => [day, data.days[day].sets]))}
          format={(value, day) => `${formatShortDate(day)}: ${value ? value + (value === 1 ? ' set' : ' sets') : 'rest'}`} />
      </Section>
      <Section title="By exercise" action={
        <Select aria-label="Exercise" className="max-w-full" value={exercise.key} onChange={(event) => setPicked(event.target.value)}>
          {data.exercises.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}
        </Select>
      } note={by === 'oneRep' ? 'Estimated from sets of 12 reps or fewer (Epley formula).' : undefined}>
        {lifted && <Select aria-label="Exercise measure" value={by} onChange={(event) => setMeasure(event.target.value as Measure)}>
          {(Object.keys(measures) as Measure[]).map((key) => <option key={key} value={key}>{measures[key]}</option>)}
        </Select>}
        {best ? <>
          <Stats>
            <StatTile label="Best" value={unit(best[by])} hint={formatShortDate(best.day)} />
            <StatTile label="Latest" value={unit(series[series.length - 1][by])} hint={formatShortDate(series[series.length - 1].day)}
              delta={series.length > 1 ? { value: Math.round((series[series.length - 1][by] - series[0][by]) * 10) / 10, period: 'since ' + formatShortDate(series[0].day), format: unit } : undefined} />
            <StatTile label="Days done" value={series.length} />
          </Stats>
          {shown.length > 1 && <BarChart label={`${exercise.name}, ${measures[by].toLowerCase()} by day`} accent={accent} height={130} labels="max" separate={by === 'oneRep' || by === 'heaviest'} format={unit}
            data={shown.map((day) => ({ key: day.day, label: day.day.slice(5).replace('-', '/'), name: formatShortDate(day.day), value: day[by] }))} />}
        </> : <p className="text-sm text-ink-soft">Not done in this period.</p>}
      </Section>
      <Section title="Most trained">
        <RankList label="Sets by exercise" accent={accent} limit={6} format={(value) => value + (value === 1 ? ' set' : ' sets')}
          rows={data.exercises.map((item) => ({ key: item.key, name: item.name, value: item.days.filter((day) => day.day >= from).reduce((n, day) => n + day.sets, 0) }))
            .filter((row) => row.value > 0).sort((a, b) => b.value - a.value)} />
      </Section>
      <Button onClick={() => downloadCsv('workouts', toCsv(workoutRows(rows)))}><Download className="size-4" /> Download workouts as CSV</Button>
    </div>
  )
}
