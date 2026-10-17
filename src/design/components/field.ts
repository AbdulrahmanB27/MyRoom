import { cn } from '../cn'

/**
 * Keyboard focus on a field: the border turns lamp amber with a soft halo
 * of it. Text fields match :focus-visible whenever they hold the caret, so
 * this shows on a click too; the global outline steps aside for it.
 */
export const fieldFocus = 'focus-visible:border-focus focus-visible:ring-3 focus-visible:ring-focus/20 focus-visible:outline-none'

/** A boxed field without its padding (SearchInput pads around its icons). */
export const fieldSurface = cn(
  'rounded-control border border-line bg-surface text-sm text-ink placeholder:text-ink-faint',
  'transition-[border-color,box-shadow] duration-150',
  fieldFocus,
  'disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-ink-soft',
)

/** The look every boxed field shares (Input, Textarea): paper well, faint placeholder, quiet disabled well. */
export const fieldClass = cn(fieldSurface, 'px-3 py-2')
