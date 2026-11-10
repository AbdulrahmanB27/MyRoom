/**
 * An accent as a fill under surface-coloured text (a selected day, a
 * share printed on its segment): the accent drawn a little over a quarter
 * of the way toward the ink. On its own Ideas' amber carries the paper's
 * text at only 3.9:1, Habits' green at 4.4:1 and the charts' amber at
 * 3.1:1; mixed, every accent and chart colour reads at 4.7:1 or better in
 * light (Ideas 5.6:1), and better still in dark, where the ink is the
 * light end. Measured, not estimated.
 */
export function accentFill(accent: string): string {
  return `color-mix(in oklab, ${accent} 72%, var(--color-ink))`
}

/** An accent washed into the paper: a quiet tint behind ink text (a hovered bar, a band). */
export function accentWash(accent: string, amount = 16): string {
  return `color-mix(in oklab, ${accent} ${amount}%, var(--color-surface))`
}
