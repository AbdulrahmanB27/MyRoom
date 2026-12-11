/**
 * A shortcut that works anywhere in Windows, as the desktop app reads it
 * (desktop/src-tauri/src/dock.rs, `parse`): 'Ctrl+Alt+M'. By the key's
 * place rather than what it types — with Alt held, a letter types symbols
 * on some layouts.
 */
const NAMED: Record<string, string> = {
  Space: 'Space',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
}

type Pressed = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>

/** The shortcut pressed, or undefined while it is not one yet: a modifier alone, or a key every app types with. */
export function hotkeyFrom({ code, ctrlKey, altKey, shiftKey, metaKey }: Pressed): string | undefined {
  const key = /^(?:Key([A-Z])|Digit([0-9])|(F[0-9]{1,2}))$/.exec(code)
  const name = key ? (key[1] ?? key[2] ?? key[3]) : NAMED[code]
  if (!name) return undefined
  if (!ctrlKey && !altKey && !metaKey && !key?.[3]) return undefined
  return [ctrlKey && 'Ctrl', altKey && 'Alt', shiftKey && 'Shift', metaKey && 'Win', name].filter(Boolean).join('+')
}
