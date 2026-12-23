import { useId } from 'react'
import { cn } from '../cn'
import { formatNumber, linearMove, tipAlign, useMarkFocus } from './shared'

export interface BarDatum {
  /** Stable key, e.g. the day's 'YYYY-MM-DD'. */
  key: string
  /** Under the bar: 'M', '10'. Thinned out past 14 bars, or 7 when it is a date. */
  label: string
  value: number
  /** The bar's full name in its tip and for screen readers: 'Tue, Nov 10'. Defaults to `label`. */
  name?: string
}

export interface BarChartProps {
  data: BarDatum[]
  /** What it shows, as its accessible name: 'Tasks done, last 14 days'. */
  label: string
  /** The bars' colour: the module's accent. */
  accent: string
  /** The bar to pick out — today: a quiet band behind it, its value printed, its label in ink. */
  highlight?: string
  /** How a value reads in tips and labels: '3 done', '1h 30m'. Default: the number. */
  format?: (value: number) => string
  /** Values printed on the chart: the highlighted bar's (default, else the tallest), the tallest's, or none. */
  labels?: 'highlight' | 'max' | 'none'
  /** Plot height in px, the value label's room included; the axis row is extra. Default 96. */
  height?: number
  /** The bars don't add up to anything — rates, averages, bests: speak only the tallest. */
  separate?: boolean
  /** Spoken after the name: 'Total 18, most on Thursday'. Default: the total and the tallest bar. */
  summary?: string
  className?: string
}

/** Room above the bars for the printed value. */
const LABEL_ROOM = 18

/**
 * Bars over a few days or weeks — one series in the module's accent, thin
 * (24px at most) with 4px rounded tops on a hairline baseline. Every bar
 * keeps the full accent (3:1 or better on the surface); the highlighted
 * one (today) stands in a quiet band with its value printed over it;
 * every bar's value shows in its tip on hover and on keyboard focus (one
 * Tab stop, ←/→ from bar to bar), and screen readers get each bar as a
 * list item. Nothing animates: a chart that grows on every refresh is
 * noise on a dashboard.
 */
export function BarChart({
  data,
  label,
  accent,
  highlight,
  format = formatNumber,
  labels = 'highlight',
  height = 96,
  separate = false,
  summary,
  className,
}: BarChartProps) {
  const summaryId = useId()
  const count = data.length
  const max = Math.max(0, ...data.map((datum) => datum.value))
  const tallest = data.findIndex((datum) => datum.value === max && max > 0)
  const highlighted = data.findIndex((datum) => datum.key === highlight)
  const printed =
    labels === 'none' ? -1 : labels === 'max' ? tallest : highlighted >= 0 ? highlighted : tallest
  const focus = useMarkFocus(count, highlighted >= 0 ? highlighted : count - 1, linearMove)
  // Past two weeks every label would crowd, and '12/17' does past one: about seven, counted back from the last bar.
  const wide = data.some((datum) => datum.label.length > 3)
  const every = count > (wide ? 7 : 14) ? Math.ceil(count / 7) : 1
  const plot = height - LABEL_ROOM
  const total = data.reduce((sum, datum) => sum + datum.value, 0)
  const spoken =
    summary ??
    (tallest >= 0
      ? `${separate ? 'Most' : `Total ${format(total)}; most`} ${format(max)}, ${data[tallest].name ?? data[tallest].label}.`
      : 'Nothing yet.')

  return (
    <figure className={cn('min-w-0', className)}>
      <div
        {...focus.container}
        role="list"
        aria-label={label}
        aria-describedby={summaryId}
        className="flex items-end gap-0.5"
        style={{ height }}
      >
        {data.map((datum, index) => {
          const name = datum.name ?? datum.label
          const text = `${name}: ${format(datum.value)}`
          const picked = index === highlighted
          const barHeight = max > 0 ? Math.max((datum.value / max) * plot, datum.value > 0 ? 2 : 0) : 0
          const align = tipAlign(index, count)
          return (
            <span
              key={datum.key}
              {...focus.item(index)}
              role="listitem"
              aria-label={text}
              aria-current={picked || undefined}
              data-tip={text}
              data-tip-side="top"
              data-tip-align={align}
              className={cn(
                'flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-t-[5px]',
                'transition-colors duration-150 hover:bg-surface-2 focus-visible:bg-surface-2',
                picked && 'bg-surface-2',
              )}
            >
              {index === printed && (
                // Wider than its bar, it hangs inward at either end of the chart, never past its edge.
                <span
                  aria-hidden
                  className={cn(
                    'mb-0.5 text-2xs leading-4 font-semibold whitespace-nowrap text-ink',
                    align === 'start' && 'self-start',
                    align === 'end' && 'self-end',
                  )}
                >
                  {format(datum.value)}
                </span>
              )}
              {barHeight > 0 ? (
                <span
                  aria-hidden
                  className="block w-full max-w-6 rounded-t-[4px]"
                  style={{ height: barHeight, backgroundColor: accent }}
                />
              ) : (
                // A day with nothing still has its place: a stub on the baseline.
                <span aria-hidden className="block h-0.5 w-full max-w-6 rounded-full bg-line-strong" />
              )}
            </span>
          )
        })}
      </div>
      <div aria-hidden className="flex gap-0.5 border-t border-line pt-1">
        {data.map((datum, index) => (
          <span
            key={datum.key}
            className={cn(
              'min-w-0 flex-1 overflow-visible text-center text-2xs leading-4 whitespace-nowrap',
              index === highlighted ? 'font-semibold text-ink' : 'text-ink-faint',
            )}
          >
            {(count - 1 - index) % every === 0 ? datum.label : ''}
          </span>
        ))}
      </div>
      <figcaption id={summaryId} className="sr-only">
        {spoken}
      </figcaption>
    </figure>
  )
}
