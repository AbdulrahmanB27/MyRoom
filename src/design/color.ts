/**
 * An accent as a fill under surface-coloured text (a selected day, a
 * chart's value badge): the accent drawn a fifth of the way toward the
 * ink. On its own Ideas' amber carries the paper's text at only 3.9:1 and
 * Habits' green at 4.4:1; mixed, every accent reads at 5:1 or better in
 * light, and better still in dark, where the ink is the light end.
 */
export function accentFill(accent: string): string {
  return `color-mix(in oklab, ${accent} 80%, var(--color-ink))`
}

/** An accent washed into the paper: a quiet tint behind ink text (a hovered bar, a band). */
export function accentWash(accent: string, amount = 16): string {
  return `color-mix(in oklab, ${accent} ${amount}%, var(--color-surface))`
}
