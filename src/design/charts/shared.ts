import { useCallback, useRef, useState, type KeyboardEvent } from 'react'

/**
 * What the charts share: the number format, the series order for parts
 * without a colour of their own, and the keyboard for walking a chart's
 * marks — one Tab stop, the arrows from mark to mark, each showing its
 * tip on focus as it does on hover.
 */

const whole = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })

/** 1,284 in full; compact from 10,000 (12.9K); one decimal at most. */
export function formatNumber(value: number): string {
  return Math.abs(value) >= 10_000 ? compact.format(value) : whole.format(value)
}

/** The series colours in their fixed order (index.css, `--color-chart-*`); never cycled. */
export const SERIES = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)',
  'var(--color-chart-4)',
  'var(--color-chart-5)',
] as const

/** The colour of everything folded into "Other". */
export const OTHER = 'var(--color-chart-other)'

/** Where a mark's tip anchors so it stays inside the chart near its edges. */
export function tipAlign(index: number, count: number): 'start' | 'end' | undefined {
  if (count < 4) return undefined
  if (index < 2) return 'start'
  if (index > count - 3) return 'end'
  return undefined
}

/**
 * One Tab stop over a chart's marks. `move` says where a key goes from an
 * index (or undefined: not ours); focus follows. Spread `container` on the
 * element that holds the marks and `item(index)` on each mark (they need
 * `data-index`).
 */
export function useMarkFocus(count: number, initial: number, move: (key: string, from: number) => number | undefined) {
  const [active, setActive] = useState(initial)
  const ref = useRef<HTMLElement | null>(null)
  const current = Math.min(Math.max(active, 0), Math.max(count - 1, 0))

  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const next = move(event.key, current)
      if (next === undefined || event.ctrlKey || event.metaKey || event.altKey) return
      event.preventDefault()
      const index = Math.min(Math.max(next, 0), count - 1)
      setActive(index)
      ref.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.focus()
    },
    [count, current, move],
  )

  return {
    container: { ref: (element: HTMLElement | null) => void (ref.current = element), onKeyDown },
    item: (index: number) => ({
      'data-index': index,
      tabIndex: index === current ? 0 : -1,
      onFocus: () => setActive(index),
    }),
  }
}

/** ←/→ (and ↑/↓) one mark, Home/End to the ends: the keys of a row of bars. */
export function linearMove(key: string, from: number): number | undefined {
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      return from - 1
    case 'ArrowRight':
    case 'ArrowDown':
      return from + 1
    case 'Home':
      return 0
    case 'End':
      return Number.MAX_SAFE_INTEGER
    default:
      return undefined
  }
}
