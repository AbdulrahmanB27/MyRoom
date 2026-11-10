import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '../cn'
import { formatNumber, linearMove, OTHER, SERIES, useMarkFocus } from './shared'

export interface Segment {
  key: string
  /** Its name in the legend and tip: 'Work'. */
  label: string
  value: number
  /** Its own colour (a category's); without one it takes the next series colour. */
  color?: string
}

export interface SegmentedBarProps {
  /** The parts in the order they sit, left to right. */
  segments: Segment[]
  /** What it splits, as its accessible name: 'Hours by category this week'. */
  label: string
  /**
   * 'tall' (default): 28px, standing alone in a card, each block's share
   * printed on it where it fits, with a legend of names. 'thin': 8px and
   * no text, for beside or above a list that already gives each part's
   * name and figure.
   */
  variant?: 'tall' | 'thin'
  /** How an amount reads in tips (and on blocks with print="value"): '12h 30m'. */
  format?: (value: number) => string
  /** What a tall block prints: its share (default, '46%') or its amount. */
  print?: 'share' | 'value'
  /** The legend of names under it; default on for tall, off for thin. */
  legend?: boolean
  className?: string
}

interface Part {
  key: string
  label: string
  value: number
  color: string
}

/** Parts without a colour of their own past the five series colours fold into one "Other", never a cycled sixth. */
function partsOf(segments: Segment[]): Part[] {
  const shown = segments.filter((segment) => segment.value > 0)
  const parts: Part[] = []
  const tail: Segment[] = []
  let uncoloured = 0
  for (const segment of shown) {
    if (segment.color) parts.push({ ...segment, color: segment.color })
    else if (uncoloured < SERIES.length) parts.push({ ...segment, color: SERIES[uncoloured++] })
    else tail.push(segment)
  }
  if (tail.length === 1) parts.push({ ...tail[0], color: OTHER })
  if (tail.length > 1) {
    parts.push({ key: 'other', label: 'Other', value: tail.reduce((sum, part) => sum + part.value, 0), color: OTHER })
  }
  return parts
}

/** The label colour that reads on a fill: white or near-black, whichever contrasts more (WCAG). */
function inkOn(fill: string): string {
  // 'rgb(55, 114, 187)' from a hex; 'color(srgb 0.2 0.4 0.7)' from a colour mixed in the page.
  const rgb = /rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(fill)
  const srgb = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(fill)
  const channels = rgb ? rgb.slice(1, 4).map((c) => Number(c) / 255) : srgb?.slice(1, 4).map(Number)
  if (!channels) return '#ffffff'
  const [r, g, b] = channels.map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const onWhite = 1.05 / (luminance + 0.05)
  const onBlack = (luminance + 0.05) / 0.0575
  return onWhite >= onBlack ? '#ffffff' : '#1b150f'
}

/**
 * One whole split into its parts, as one bar: widths in proportion, a 2px
 * surface gap between blocks, nothing for a part at zero. Tall, it stands
 * alone — each block's share printed at its leading edge when it fits
 * (white or near-black, whichever reads on that fill), the names in a
 * legend below in block order. Thin, it sits beside figures that already
 * say the numbers. Every block's name, amount and share are in its tip, on
 * hover and on keyboard focus (one Tab stop, ←/→), and in its spoken name.
 */
export function SegmentedBar({
  segments,
  label,
  variant = 'tall',
  format = formatNumber,
  print = 'share',
  legend = variant === 'tall',
  className,
}: SegmentedBarProps) {
  const parts = partsOf(segments)
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  const barRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [inks, setInks] = useState<Record<string, string>>({})
  const focus = useMarkFocus(parts.length, 0, linearMove)
  const tall = variant === 'tall'
  const signature = parts.map((part) => `${part.key}:${part.color}`).join('|')

  useLayoutEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const observer = new ResizeObserver(() => setWidth(bar.clientWidth))
    observer.observe(bar)
    setWidth(bar.clientWidth)
    return () => observer.disconnect()
  }, [])

  // The fills are tokens (or a category's own colour), resolved only on screen: read them
  // there, and again when the theme or the glass changes what they resolve to.
  useLayoutEffect(() => {
    const bar = barRef.current
    if (!tall || !bar) return
    const read = () => {
      const next: Record<string, string> = {}
      bar.querySelectorAll<HTMLElement>('[data-part]').forEach((block) => {
        next[block.dataset.part!] = inkOn(getComputedStyle(block).backgroundColor)
      })
      setInks((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next))
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-glass'] })
    return () => observer.disconnect()
  }, [tall, signature])

  const share = (value: number) => (total > 0 ? Math.round((value / total) * 100) : 0)
  const room = width - 2 * Math.max(parts.length - 1, 0)

  return (
    <figure className={cn('min-w-0', className)}>
      <div ref={barRef} className="w-full">
        <div
          {...focus.container}
          role="list"
          aria-label={label}
          className={cn('flex w-full gap-0.5', tall ? 'h-7' : 'h-2')}
        >
          {parts.map((part, index) => {
            const pct = share(part.value)
            const text = `${part.label}: ${format(part.value)}, ${pct}%`
            const printed = print === 'share' ? `${pct}%` : format(part.value)
            // Printed only where it fits with room on both sides; otherwise its tip and name carry it.
            const fits = tall && (part.value / total) * room >= printed.length * 7 + 14
            const first = index === 0
            const last = index === parts.length - 1
            return (
              <span
                key={part.key}
                {...focus.item(index)}
                data-part={part.key}
                role="listitem"
                aria-label={text}
                data-tip={text}
                data-tip-side={tall ? undefined : 'top'}
                data-tip-align={first && parts.length > 1 ? 'start' : last && parts.length > 1 ? 'end' : undefined}
                className={cn(
                  'flex h-full min-w-0.5 items-center overflow-visible',
                  tall ? 'rounded-[4px]' : cn(first && 'rounded-l-full', last && 'rounded-r-full'),
                )}
                style={{ flexGrow: part.value, flexBasis: 0, backgroundColor: part.color }}
              >
                {fits && (
                  <span
                    aria-hidden
                    className="px-2 text-xs font-semibold whitespace-nowrap"
                    style={{ color: inks[part.key] }}
                  >
                    {printed}
                  </span>
                )}
              </span>
            )
          })}
        </div>
      </div>
      {legend && parts.length > 0 && (
        <figcaption aria-hidden className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft">
          {parts.map((part) => (
            <span key={part.key} className="inline-flex min-w-0 items-center gap-1.5">
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: part.color }} />
              <span className="truncate">{part.label}</span>
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  )
}
