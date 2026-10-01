import { comboAria as ariaFor, comboText as textFor, formatCombo } from './keymap'

/** macOS (and iPadOS with a keyboard): 'mod' is ⌘ there, Ctrl everywhere else. */
export const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)

/** Key-cap labels for this platform: 'mod+k' → ['Ctrl', 'K'] or ['⌘', 'K']. */
export function comboParts(combo: string): string[] {
  return formatCombo(combo, isMac)
}

/** For tooltips and placeholders: 'Ctrl+K' or '⌘K'. */
export function comboText(combo: string): string {
  return textFor(combo, isMac)
}

/** For aria-keyshortcuts: 'Control+K' or 'Meta+K'. */
export function comboAria(combo: string): string {
  return ariaFor(combo, isMac)
}
