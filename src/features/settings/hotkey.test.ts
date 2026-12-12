import { describe, expect, it } from 'vitest'
import { hotkeyFrom } from './hotkey'

const press = (keyCode: number, held: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) =>
  hotkeyFrom({ keyCode, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...held })

describe('a shortcut for anywhere in Windows', () => {
  it('is written the way the desktop app reads it', () => {
    expect(press(0x4d, { ctrlKey: true, altKey: true })).toBe('Ctrl+Alt+M')
    expect(press(0x20, { metaKey: true, shiftKey: true })).toBe('Shift+Win+Space')
    expect(press(0x37, { altKey: true })).toBe('Alt+7')
    expect(press(0xc0, { ctrlKey: true })).toBe('Ctrl+`')
    expect(press(0x78)).toBe('F9')
    expect(press(0x87)).toBe('F24')
  })

  it('is not a modifier alone, nor a key every app types with', () => {
    expect(press(0x11, { ctrlKey: true })).toBeUndefined()
    expect(press(0x4d)).toBeUndefined()
    expect(press(0x4d, { shiftKey: true })).toBeUndefined()
    expect(press(0x0d, { ctrlKey: true })).toBeUndefined()
    expect(press(0x88)).toBeUndefined()
  })
})
