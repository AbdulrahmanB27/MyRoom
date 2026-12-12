import { describe, expect, it } from 'vitest'
import { hearHotkey } from './hotkey'

const press = (keyCode: number, held: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) =>
  hearHotkey({ keyCode, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...held })

const keys = (heard: ReturnType<typeof hearHotkey>) => (heard && 'keys' in heard ? heard.keys : undefined)
const refused = (heard: ReturnType<typeof hearHotkey>) => heard !== undefined && 'refused' in heard

describe('a shortcut for anywhere in Windows', () => {
  it('is written the way the desktop app reads it', () => {
    expect(keys(press(0x4d, { ctrlKey: true, altKey: true }))).toBe('Ctrl+Alt+M')
    expect(keys(press(0x4b, { ctrlKey: true, shiftKey: true }))).toBe('Ctrl+Shift+K')
    expect(keys(press(0x37, { altKey: true, shiftKey: true }))).toBe('Alt+Shift+7')
    expect(keys(press(0x20, { ctrlKey: true, altKey: true }))).toBe('Ctrl+Alt+Space')
    expect(keys(press(0xc0, { ctrlKey: true, altKey: true, shiftKey: true }))).toBe('Ctrl+Alt+Shift+`')
    expect(keys(press(0x78, { ctrlKey: true, shiftKey: true }))).toBe('Ctrl+Shift+F9')
  })

  it('may be a spare F-key alone, which no app types with', () => {
    expect(keys(press(0x7c))).toBe('F13')
    expect(keys(press(0x87, { ctrlKey: true }))).toBe('Ctrl+F24')
  })

  it('waits while only modifiers are held', () => {
    for (const modifier of [0x10, 0x11, 0x12, 0x5b, 0x5c]) {
      expect(press(modifier, { ctrlKey: true, altKey: true })).toBeUndefined()
    }
  })

  it('refuses keys Windows or the apps already use, and says why', () => {
    // The Windows key is Windows' own; F12 is kept for debuggers.
    expect(refused(press(0x58, { metaKey: true }))).toBe(true)
    expect(refused(press(0x20, { metaKey: true, shiftKey: true }))).toBe(true)
    expect(refused(press(0x7b, { ctrlKey: true, altKey: true }))).toBe(true)
    // One modifier, or none, is some app's: Find, closing a window, typing.
    expect(refused(press(0x46, { ctrlKey: true }))).toBe(true)
    expect(refused(press(0x73, { altKey: true }))).toBe(true)
    expect(refused(press(0x20, { altKey: true }))).toBe(true)
    expect(refused(press(0x78))).toBe(true)
    expect(refused(press(0x4d))).toBe(true)
    expect(refused(press(0x4d, { shiftKey: true }))).toBe(true)
    // Keys a shortcut can't be made of.
    expect(refused(press(0x0d, { ctrlKey: true, altKey: true }))).toBe(true)
    expect(refused(press(0x88, { ctrlKey: true, altKey: true }))).toBe(true)
  })

  it('names the keys it refused', () => {
    expect(press(0x58, { metaKey: true })).toEqual({ refused: expect.stringContaining('Win+X') })
    expect(press(0x46, { ctrlKey: true })).toEqual({ refused: expect.stringContaining('Ctrl+F') })
  })
})
