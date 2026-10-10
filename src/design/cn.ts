/** Joins class names, skipping falsy values. */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

/**
 * Whether a className sizes its element itself — a width, or a share of a
 * flex row. Fields stretch to full width by default; one given its own
 * size must not stretch as well (both would apply, and the stretch can
 * win: a habit's name field once shrank to a sliver beside its category).
 */
export function setsWidth(className?: string): boolean {
  return /(?:^|\s)(?:w-|flex-(?:1|auto|initial|\[)|basis-)/.test(className ?? '')
}
