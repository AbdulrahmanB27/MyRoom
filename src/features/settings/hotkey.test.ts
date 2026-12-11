import { describe, expect, it } from 'vitest'
import { hotkeyFrom } from './hotkey'

const press = (code: string, held: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) =>
  hotkeyFrom({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...held })

describe('a shortcut for anywhere in Windows', () => {
  it('is written the way the desktop app reads it', () => {
    expect(press('KeyM', { ctrlKey: true, altKey: true })).toBe('Ctrl+Alt+M')
    expect(press('Space', { metaKey: true, shiftKey: true })).toBe('Shift+Win+Space')
    expect(press('Digit7', { altKey: true })).toBe('Alt+7')
    expect(press('Backquote', { ctrlKey: true })).toBe('Ctrl+`')
    expect(press('F9')).toBe('F9')
  })

  it('is not a modifier alone, nor a key every app types with', () => {
    expect(press('ControlLeft', { ctrlKey: true })).toBeUndefined()
    expect(press('KeyM')).toBeUndefined()
    expect(press('KeyM', { shiftKey: true })).toBeUndefined()
    expect(press('Enter', { ctrlKey: true })).toBeUndefined()
  })
})
