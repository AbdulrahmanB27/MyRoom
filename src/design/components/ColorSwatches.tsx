import { useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '../cn'
import { rovingNext } from '../roving'

export interface ColorSwatchesProps {
  /** The palette, as CSS colours. */
  colors: string[]
  value: string
  onChange: (color: string) => void
  /** The group's name, e.g. 'Colour'. */
  label: string
  /** A swatch's name, for its label and tip ('Sage'); the colour value without one. */
  nameOf?: (color: string) => string
  /**
   * 'manual' (the default): the arrow keys only move focus, and Enter, Space
   * or a click choose — a colour that saves must not save for every swatch
   * passed on the way. 'auto': moving is choosing.
   */
  activation?: 'manual' | 'auto'
  className?: string
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Pick a colour from a palette: a radiogroup of round swatches (one Tab stop,
 * arrows move, Enter or Space chooses). The selected one wears a ring in its
 * own colour. A current colour that isn't in the palette (a built-in, an old
 * choice) is shown first, so the selection is never invisible — and the one
 * it opened with stays there while it is open, so stepping off it (Sleep's
 * Indigo) never loses it for good.
 */
export function ColorSwatches({
  colors,
  value,
  onChange,
  label,
  nameOf,
  activation = 'manual',
  className,
}: ColorSwatchesProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const [opened] = useState(value)
  const extras = [opened, value].filter(
    (color, index, both) =>
      color && !colors.some((other) => same(other, color)) && both.findIndex((other) => same(other, color)) === index,
  )
  const palette = [...extras, ...colors]
  const selectedIndex = palette.findIndex((color) => same(color, value))

  function onKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const focused = refs.current.findIndex((button) => button === event.target)
    const next = rovingNext(event.key, focused >= 0 ? focused : Math.max(0, selectedIndex), palette.length)
    if (next === undefined) return
    event.preventDefault()
    refs.current[next]?.focus()
    if (activation === 'auto') onChange(palette[next])
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('flex flex-wrap items-center gap-2 pointer-coarse:gap-3', className)}
    >
      {palette.map((color, index) => {
        const selected = index === selectedIndex
        const name = nameOf?.(color) ?? color
        return (
          <button
            // Keyed by colour, not position: the colours shown first come and go
            // with the value, and the focused swatch must stay the same element.
            key={color}
            ref={(element) => {
              refs.current[index] = element
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={name}
            data-tip={nameOf ? name : undefined}
            tabIndex={selected || (selectedIndex < 0 && index === 0) ? 0 : -1}
            onClick={() => onChange(color)}
            className={cn(
              // A faint inner edge keeps pale swatches visible on paper.
              'size-6 shrink-0 rounded-full inset-ring inset-ring-ink/15 transition-transform duration-150 pointer-coarse:size-8',
              // To a finger the 32px dot answers over 44px, reaching into the wider gap, never a neighbour's.
              // ::before, not ::after — ::after is the tooltip, hidden on touch screens.
              "relative pointer-coarse:before:absolute pointer-coarse:before:-inset-1.5 pointer-coarse:before:content-['']",
              'focus-visible:outline-offset-4',
              selected ? 'ring-2 ring-offset-2 ring-offset-surface' : 'hover:scale-110',
            )}
            // The ring takes currentColor: the swatch's own.
            style={{ backgroundColor: color, color }}
          />
        )
      })}
    </div>
  )
}
