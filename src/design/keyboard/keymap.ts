/**
 * Key combos — parsing, matching and display. Pure: no DOM, no React
 * (keymap.test.ts covers it).
 *
 * A combo is modifiers then one key, joined by '+': 'mod+k', 'shift+?',
 * '?', '/', 'n', '1', 'escape', 'mod+s', 'mod+enter', 'arrowdown'.
 * 'mod' is Ctrl on Windows/Linux and ⌘ on macOS.
 *
 * Matching reads event.key only, never event.code: the desktop app's
 * live wallpaper forwards keys through CDP with no code at all, and
 * event.key is what the user's layout actually typed.
 */

export interface KeyCombo {
  /** Lowercase letter or named key ('k', 'escape', 'arrowdown'), or the literal symbol/digit ('?', '/', '1'). */
  key: string
  mod: boolean
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
}

/** What matching needs from a KeyboardEvent; plain objects work too. */
export interface KeyEventLike {
  key: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
  getModifierState?: (key: string) => boolean
}

const KEY_ALIASES: Record<string, string> = {
  esc: 'escape',
  return: 'enter',
  space: ' ',
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',
  del: 'delete',
}

const MODIFIERS: Record<string, keyof Omit<KeyCombo, 'key'>> = {
  mod: 'mod',
  ctrl: 'ctrl',
  control: 'ctrl',
  alt: 'alt',
  option: 'alt',
  shift: 'shift',
  meta: 'meta',
  cmd: 'meta',
  // The Windows key, as the desktop app writes a shortcut of its own ('Win+X').
  win: 'meta',
}

/** One printable character that isn't a letter: '?', '/', ',', '1'. Shift never counts for these. */
function isSymbolOrDigit(key: string): boolean {
  return key.length === 1 && !/^[a-z]$/.test(key)
}

export function parseCombo(combo: string): KeyCombo {
  const raw = combo.trim()
  // A trailing '+' is the plus key itself: '+', 'mod++'.
  const plusKey = raw === '+' || raw.endsWith('++')
  const parts = plusKey ? [...(raw === '+' ? [] : raw.slice(0, -2).split('+')), '+'] : raw.split('+')
  const keyPart = parts.pop() ?? ''
  if (!keyPart) throw new Error(`Shortcut "${combo}" has no key`)
  const parsed: KeyCombo = { key: '', mod: false, ctrl: false, alt: false, shift: false, meta: false }
  for (const part of parts) {
    const modifier = MODIFIERS[part.trim().toLowerCase()]
    if (!modifier) throw new Error(`Unknown modifier "${part}" in shortcut "${combo}"`)
    parsed[modifier] = true
  }
  const lower = keyPart.toLowerCase()
  parsed.key = KEY_ALIASES[lower] ?? lower
  return parsed
}

/** Whether the combo needs Ctrl, ⌘ or Alt — the ones that may fire while typing. */
export function usesModifier(combo: KeyCombo): boolean {
  return combo.mod || combo.ctrl || combo.alt || combo.meta
}

/**
 * The modifiers that mean a shortcut. AltGr (European layouts type '@',
 * '{', '€' with it) is typing, not a chord: Windows reports it as
 * Ctrl+Alt, so Ctrl+Alt with a typed symbol counts as no modifier too.
 */
export function effectiveModifiers(event: KeyEventLike) {
  const typedSymbol = event.key.length === 1 && !/^[a-z0-9]$/i.test(event.key)
  const altGraph = event.getModifierState?.('AltGraph') === true || (event.ctrlKey && event.altKey && typedSymbol)
  return {
    ctrl: event.ctrlKey && !altGraph,
    alt: event.altKey && !altGraph,
    shift: event.shiftKey,
    meta: event.metaKey,
  }
}

/**
 * Letters and named keys match case-insensitively with Shift exact
 * (n ≠ Shift+N). Symbols and digits match on event.key alone — which of
 * them need Shift differs by layout ('?' is Shift+/ on US, Shift+ß on
 * German; AZERTY types digits with Shift).
 */
export function matchCombo(event: KeyEventLike, combo: KeyCombo, isMac: boolean): boolean {
  if (typeof event.key !== 'string' || event.key === '') return false
  const modifiers = effectiveModifiers(event)
  if (modifiers.ctrl !== (combo.ctrl || (combo.mod && !isMac))) return false
  if (modifiers.meta !== (combo.meta || (combo.mod && isMac))) return false
  if (modifiers.alt !== combo.alt) return false
  const key = event.key.toLowerCase()
  if (isSymbolOrDigit(combo.key)) return key === combo.key
  return key === combo.key && modifiers.shift === combo.shift
}

interface ElementLike {
  tagName?: string
  type?: string
  value?: unknown
  isContentEditable?: boolean
  textContent?: string | null
  getAttribute?: (name: string) => string | null
  /** The form around a field (inputs have it built in). */
  form?: unknown
  closest?: (selector: string) => unknown
  querySelectorAll?: (selector: string) => ArrayLike<unknown>
}

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'])
const TYPING_ROLES = new Set(['textbox', 'searchbox', 'combobox', 'listbox', 'spinbutton'])

/** Where keys are text (or a picker's own navigation), so single-key shortcuts must stay out. */
export function isTypingTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false
  const element = target as ElementLike
  const tag = element.tagName?.toUpperCase()
  if (tag === 'INPUT') return !NON_TEXT_INPUTS.has(String(element.type ?? 'text').toLowerCase())
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (element.isContentEditable) return true
  const role = element.getAttribute?.('role')
  return role != null && TYPING_ROLES.has(role)
}

function holdsText(element: ElementLike): boolean {
  const tag = element.tagName?.toUpperCase()
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    return isTypingTarget(element) && typeof element.value === 'string' && element.value.length > 0
  }
  if (element.isContentEditable) return (element.textContent ?? '').trim().length > 0
  return false
}

/**
 * A typing target holding text, or sitting in a form that does (Tab from
 * a typed title onto an empty author field or a priority picker) —
 * Escape then only leaves the field, and nothing typed is lost.
 */
export function hasTypedContent(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false
  const element = target as ElementLike
  if (holdsText(element)) return true
  const form = (element.form ?? element.closest?.('form')) as ElementLike | null | undefined
  if (!form?.querySelectorAll) return false
  return Array.from(form.querySelectorAll('input, textarea')).some((field) => holdsText(field as ElementLike))
}

const KEY_NAMES: Record<string, string> = {
  escape: 'Esc',
  enter: 'Enter',
  tab: 'Tab',
  ' ': 'Space',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  backspace: 'Backspace',
  delete: 'Del',
  home: 'Home',
  end: 'End',
  pageup: 'PgUp',
  pagedown: 'PgDn',
}

/**
 * A combo as key-cap labels in the platform's words: 'mod+k' →
 * ['Ctrl', 'K'] / ['⌘', 'K'], 'escape' → ['Esc'], 'shift+?' → ['?']
 * (symbols show as typed). macOS orders its modifiers ⌃⌥⇧⌘.
 */
export function formatCombo(combo: string, isMac: boolean): string[] {
  const parsed = parseCombo(combo)
  const parts: string[] = []
  if (parsed.ctrl || (parsed.mod && !isMac)) parts.push(isMac ? '⌃' : 'Ctrl')
  if (parsed.alt) parts.push(isMac ? '⌥' : 'Alt')
  if (parsed.shift && !isSymbolOrDigit(parsed.key)) parts.push(isMac ? '⇧' : 'Shift')
  if (parsed.meta || (parsed.mod && isMac)) parts.push(isMac ? '⌘' : 'Win')
  const key = parsed.key
  parts.push(KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1)))
  return parts
}

/** One line of text for a tooltip or placeholder: 'Ctrl+K' / '⌘K', 'N', ','. */
export function comboText(combo: string, isMac: boolean): string {
  return formatCombo(combo, isMac).join(isMac ? '' : '+')
}

const ARIA_KEYS: Record<string, string> = {
  escape: 'Escape',
  enter: 'Enter',
  tab: 'Tab',
  ' ': 'Space',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  backspace: 'Backspace',
  delete: 'Delete',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
}

/** The combo in aria-keyshortcuts syntax: 'mod+k' → 'Control+K' / 'Meta+K', ',' → ','. */
export function comboAria(combo: string, isMac: boolean): string {
  const parsed = parseCombo(combo)
  const parts: string[] = []
  if (parsed.ctrl || (parsed.mod && !isMac)) parts.push('Control')
  if (parsed.alt) parts.push('Alt')
  if (parsed.shift && !isSymbolOrDigit(parsed.key)) parts.push('Shift')
  if (parsed.meta || (parsed.mod && isMac)) parts.push('Meta')
  const key = parsed.key
  parts.push(ARIA_KEYS[key] ?? (key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1)))
  return parts.join('+')
}

/** A stable identity for "the same keys", used to spot shortcuts a nearer one shadows. */
export function comboIdentity(combo: KeyCombo): string {
  const shift = combo.shift && !isSymbolOrDigit(combo.key)
  return [combo.mod && 'mod', combo.ctrl && 'ctrl', combo.alt && 'alt', shift && 'shift', combo.meta && 'meta', combo.key]
    .filter(Boolean)
    .join('+')
}
