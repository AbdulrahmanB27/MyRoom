/**
 * A shortcut that works anywhere in Windows, as the desktop app reads it
 * (desktop/src-tauri/src/dock.rs, `parse` — the same rules, kept in step):
 * 'Ctrl+Alt+M'. Read from the key's Windows code, `keyCode` — what the app
 * registers it by, and what the wallpaper's keys carry: they come through
 * CDP with no `code` at all (src/design/keyboard/keymap.ts), and with Alt
 * held a letter's `key` is a symbol on some layouts.
 *
 * Only keys nothing else is using: two of Ctrl, Alt and Shift with one
 * more key — one alone is some app's (Ctrl+F is every app's Find, Alt+F4
 * closes windows) — or F13–F24, which no app types with. Never the Windows
 * key, whose shortcuts Windows keeps for itself, and never F12, kept for
 * debuggers (RegisterHotKey's documentation).
 */
const NAMED: Record<number, string> = {
  0x20: 'Space',
  0xc0: '`',
  0xbd: '-',
  0xbb: '=',
  0xdb: '[',
  0xdd: ']',
  0xdc: '\\',
  0xba: ';',
  0xde: "'",
  0xbc: ',',
  0xbe: '.',
  0xbf: '/',
}

/** Shift, Ctrl, Alt and the Windows keys: a chord still being pressed. */
const MODIFIER_KEYS = new Set([0x10, 0x11, 0x12, 0x5b, 0x5c])
const F12 = 0x7b
const F13 = 0x7c
const F24 = 0x87

type Pressed = Pick<KeyboardEvent, 'keyCode' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>

/** The keys to keep, or why these can't be — a sentence to show. */
export type Heard = { keys: string } | { refused: string }

/** What a key-down while listening comes to; undefined while it is only a modifier so far. */
export function hearHotkey({ keyCode, ctrlKey, altKey, shiftKey, metaKey }: Pressed): Heard | undefined {
  if (MODIFIER_KEYS.has(keyCode)) return undefined
  const letterOrDigit = (keyCode >= 0x41 && keyCode <= 0x5a) || (keyCode >= 0x30 && keyCode <= 0x39)
  const functionKey = keyCode >= 0x70 && keyCode <= F24
  const name = letterOrDigit ? String.fromCharCode(keyCode) : functionKey ? `F${keyCode - 0x6f}` : NAMED[keyCode]
  if (!name) return { refused: 'That key can’t be in a shortcut — use a letter, a digit, Space or an F-key.' }
  const keys = [ctrlKey && 'Ctrl', altKey && 'Alt', shiftKey && 'Shift', metaKey && 'Win', name].filter(Boolean).join('+')
  if (metaKey) return { refused: `${keys} is Windows’ own — it keeps the Windows key for its shortcuts.` }
  if (keyCode === F12) return { refused: 'Windows keeps F12 for itself — choose another key.' }
  const held = [ctrlKey, altKey, shiftKey].filter(Boolean).length
  if (held < 2 && !(keyCode >= F13 && keyCode <= F24)) {
    return { refused: `${keys} belongs to the apps themselves — hold two of Ctrl, Alt and Shift with the key.` }
  }
  return { keys }
}
