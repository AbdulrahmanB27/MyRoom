/**
 * A shortcut that works anywhere in Windows, as the desktop app reads it
 * (desktop/src-tauri/src/dock.rs, `parse`): 'Ctrl+Alt+M'. Read from the
 * key's Windows code, `keyCode` — what the app registers it by, and what
 * the wallpaper's keys carry: they come through CDP with no `code` at all
 * (src/design/keyboard/keymap.ts), and with Alt held a letter's `key` is a
 * symbol on some layouts.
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

type Pressed = Pick<KeyboardEvent, 'keyCode' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>

/** The shortcut pressed, or undefined while it is not one yet: a modifier alone, or a key every app types with. */
export function hotkeyFrom({ keyCode, ctrlKey, altKey, shiftKey, metaKey }: Pressed): string | undefined {
  const letterOrDigit = (keyCode >= 0x41 && keyCode <= 0x5a) || (keyCode >= 0x30 && keyCode <= 0x39)
  const functionKey = keyCode >= 0x70 && keyCode <= 0x87
  const name = letterOrDigit ? String.fromCharCode(keyCode) : functionKey ? `F${keyCode - 0x6f}` : NAMED[keyCode]
  if (!name) return undefined
  if (!ctrlKey && !altKey && !metaKey && !functionKey) return undefined
  return [ctrlKey && 'Ctrl', altKey && 'Alt', shiftKey && 'Shift', metaKey && 'Win', name].filter(Boolean).join('+')
}
