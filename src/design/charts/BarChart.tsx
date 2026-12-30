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
  const values = data.map((datum) => datum.value)
  const max = Math.max(0, ...values)
  const min = Math.min(0, ...values)
  const peak = Math.max(max, -min)
  const tallest = values.findIndex((value) => Math.abs(value) === peak && peak > 0)
  const highlighted = data.findIndex((datum) => datum.key === highlight)
  const printed =
    labels === 'none' ? -1 : labels === 'max' ? tallest : highlighted >= 0 ? highlighted : tallest
  const focus = useMarkFocus(count, highlighted >= 0 ? highlighted : count - 1, linearMove)
  // Past two weeks every label would crowd, and '12/17' does past one: about seven, counted back from the last bar.
  const wide = data.some((datum) => datum.label.length > 3)
  const every = count > (wide ? 7 : 14) ? Math.ceil(count / 7) : 1
  const plot = Math.max(1, height - LABEL_ROOM * (min < 0 ? 2 : 1))
  const scale = plot / (max - min || 1)
  const baseline = min < 0 ? LABEL_ROOM + max * scale : height
  const total = data.reduce((sum, datum) => sum + datum.value, 0)
  const spoken =
    summary ??
    (min < 0
      ? `${separate ? '' : 'Total ' + format(total) + '. '}Low ${format(min)}. High ${format(Math.max(...values))}.`
      : tallest >= 0
        ? `${separate ? 'Most' : `Total ${format(total)}. Most`} ${format(max)}, ${data[tallest].name ?? data[tallest].label}.`
        : count ? `All values ${format(0)}.` : 'Nothing yet.')

  return (
    <figure className={cn('min-w-0', className)}>
      <div
        {...focus.container}
        role="list"
        aria-label={label}
        aria-describedby={summaryId}
        className="relative flex items-end gap-0.5"
        style={{ height }}
      >
        {min < 0 && <span aria-hidden className="absolute inset-x-0 border-t border-line-strong" style={{ top: baseline }} />}
        {data.map((datum, index) => {
          const name = datum.name ?? datum.label
          const text = `${name}: ${format(datum.value)}`
          const picked = index === highlighted
          const negative = datum.value < 0
          const barHeight = Math.max(Math.abs(datum.value) * scale, 2)
          const top = negative ? baseline : baseline - barHeight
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
                'relative flex h-full min-w-0 flex-1 justify-center rounded-t-[5px]',
                'transition-colors duration-150 hover:bg-surface-2 focus-visible:bg-surface-2',
                picked && 'bg-surface-2',
              )}
            >
              {index === printed && (
                // Wider than its bar, it hangs inward at either end of the chart, never past its edge.
                <span
                  aria-hidden
                  className={cn(
                    'absolute text-2xs leading-4 font-semibold whitespace-nowrap text-ink',
                    align === 'start' && 'left-0',
                    align === 'end' && 'right-0',
                  )}
                  style={{ top: negative ? top + barHeight + 2 : top - LABEL_ROOM }}
                >
                  {format(datum.value)}
                </span>
              )}
              <span
                aria-hidden
                className={cn('absolute w-full max-w-6', negative ? 'rounded-b-[4px]' : 'rounded-t-[4px]')}
                style={{ top, height: barHeight, backgroundColor: negative ? 'var(--color-danger)' : datum.value ? accent : 'var(--color-line-strong)' }}
              />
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
