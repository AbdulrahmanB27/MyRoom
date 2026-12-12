import { describe, expect, it } from 'vitest'
import {
  comboAria,
  comboText,
  formatCombo,
  hasTypedContent,
  isTypingTarget,
  matchCombo,
  parseCombo,
  type KeyEventLike,
} from './keymap'

function key(value: string, modifiers: Partial<Omit<KeyEventLike, 'key'>> = {}): KeyEventLike {
  return { key: value, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...modifiers }
}

const matches = (event: KeyEventLike, combo: string, isMac = false) => matchCombo(event, parseCombo(combo), isMac)

describe('parseCombo', () => {
  it('reads modifiers and the key, lowercased', () => {
    expect(parseCombo('mod+k')).toMatchObject({ key: 'k', mod: true, ctrl: false, shift: false })
    expect(parseCombo('Shift+N')).toMatchObject({ key: 'n', shift: true })
    expect(parseCombo('ctrl+alt+Delete')).toMatchObject({ key: 'delete', ctrl: true, alt: true })
    expect(parseCombo('mod+enter')).toMatchObject({ key: 'enter', mod: true })
  })

  it('keeps symbols and digits literal', () => {
    expect(parseCombo('?').key).toBe('?')
    expect(parseCombo('shift+?')).toMatchObject({ key: '?', shift: true })
    expect(parseCombo('/').key).toBe('/')
    expect(parseCombo(',').key).toBe(',')
    expect(parseCombo('1').key).toBe('1')
  })

  it('understands aliases and the plus key', () => {
    expect(parseCombo('esc').key).toBe('escape')
    expect(parseCombo('space').key).toBe(' ')
    expect(parseCombo('down').key).toBe('arrowdown')
    expect(parseCombo('+').key).toBe('+')
    expect(parseCombo('mod++')).toMatchObject({ key: '+', mod: true })
  })

  it('rejects a combo without a key or with an unknown modifier', () => {
    expect(() => parseCombo('')).toThrow()
    expect(() => parseCombo('mod+')).toThrow()
    expect(() => parseCombo('hyper+k')).toThrow()
  })
})

describe('matchCombo', () => {
  it('matches letters case-insensitively, Shift exact', () => {
    expect(matches(key('n'), 'n')).toBe(true)
    expect(matches(key('N'), 'n')).toBe(true) // Caps Lock
    expect(matches(key('N', { shiftKey: true }), 'n')).toBe(false)
    expect(matches(key('N', { shiftKey: true }), 'shift+n')).toBe(true)
    expect(matches(key('n'), 'shift+n')).toBe(false)
  })

  it('never matches a letter held with Ctrl, Alt or Meta unless asked', () => {
    expect(matches(key('n', { ctrlKey: true }), 'n')).toBe(false)
    expect(matches(key('n', { altKey: true }), 'n')).toBe(false)
    expect(matches(key('n', { metaKey: true }), 'n')).toBe(false)
  })

  it("maps 'mod' to Ctrl off the Mac and ⌘ on it", () => {
    expect(matches(key('k', { ctrlKey: true }), 'mod+k')).toBe(true)
    expect(matches(key('k', { metaKey: true }), 'mod+k')).toBe(false)
    expect(matches(key('k', { metaKey: true }), 'mod+k', true)).toBe(true)
    expect(matches(key('k', { ctrlKey: true }), 'mod+k', true)).toBe(false)
    expect(matches(key('k'), 'mod+k')).toBe(false)
    expect(matches(key('K', { ctrlKey: true, shiftKey: true }), 'mod+k')).toBe(false)
  })

  it('matches symbols and digits on event.key, ignoring Shift (any layout)', () => {
    expect(matches(key('?', { shiftKey: true }), '?')).toBe(true) // US: Shift+/
    expect(matches(key('?', { shiftKey: true }), 'shift+?')).toBe(true)
    expect(matches(key('?'), 'shift+?')).toBe(true)
    expect(matches(key('/', { shiftKey: true }), '/')).toBe(true) // German: Shift+7
    expect(matches(key('1', { shiftKey: true }), '1')).toBe(true) // AZERTY digits
    expect(matches(key('!', { shiftKey: true }), '1')).toBe(false) // US Shift+1 is '!'
    expect(matches(key(','), ',')).toBe(true)
    expect(matches(key('/', { ctrlKey: true }), '/')).toBe(false)
  })

  it('treats AltGr as typing, not a chord', () => {
    const altGraph = { ctrlKey: true, altKey: true, getModifierState: (name: string) => name === 'AltGraph' }
    expect(matches(key('?', altGraph), '?')).toBe(true)
    // Windows reports AltGr as Ctrl+Alt; CDP events carry no AltGraph state
    expect(matches(key('/', { ctrlKey: true, altKey: true }), '/')).toBe(true)
    // …but Ctrl+Alt with a letter is a real chord
    expect(matches(key('k', { ctrlKey: true, altKey: true }), 'k')).toBe(false)
    expect(matches(key('k', { ctrlKey: true, altKey: true }), 'ctrl+alt+k')).toBe(true)
  })

  it('matches named keys by event.key', () => {
    expect(matches(key('Escape'), 'escape')).toBe(true)
    expect(matches(key('Escape'), 'esc')).toBe(true)
    expect(matches(key('ArrowDown'), 'arrowdown')).toBe(true)
    expect(matches(key('Enter', { ctrlKey: true }), 'mod+enter')).toBe(true)
    expect(matches(key('Enter', { shiftKey: true }), 'enter')).toBe(false)
    expect(matches(key(' '), 'space')).toBe(true)
  })

  it('ignores events without a key (autofill fires those)', () => {
    expect(matches(key(''), 'n')).toBe(false)
    expect(matchCombo({ ctrlKey: false } as unknown as KeyEventLike, parseCombo('n'), false)).toBe(false)
  })
})

describe('isTypingTarget / hasTypedContent', () => {
  const element = (tagName: string, extra: Record<string, unknown> = {}) => ({
    tagName,
    getAttribute: (name: string) => (name === 'role' ? ((extra.role as string | undefined) ?? null) : null),
    ...extra,
  })

  it('knows text fields from other controls', () => {
    expect(isTypingTarget(element('INPUT', { type: 'text' }))).toBe(true)
    expect(isTypingTarget(element('INPUT', { type: 'search' }))).toBe(true)
    expect(isTypingTarget(element('INPUT', { type: 'number' }))).toBe(true)
    expect(isTypingTarget(element('INPUT', { type: 'checkbox' }))).toBe(false)
    expect(isTypingTarget(element('INPUT', { type: 'range' }))).toBe(false)
    expect(isTypingTarget(element('TEXTAREA'))).toBe(true)
    expect(isTypingTarget(element('SELECT'))).toBe(true)
    expect(isTypingTarget(element('DIV', { isContentEditable: true }))).toBe(true)
    expect(isTypingTarget(element('BUTTON', { role: 'combobox' }))).toBe(true)
    expect(isTypingTarget(element('UL', { role: 'listbox' }))).toBe(true)
    expect(isTypingTarget(element('DIV', { role: 'textbox' }))).toBe(true)
    expect(isTypingTarget(element('BUTTON'))).toBe(false)
    expect(isTypingTarget(element('BODY'))).toBe(false)
    expect(isTypingTarget(null)).toBe(false)
  })

  it('sees whether a field holds text', () => {
    expect(hasTypedContent(element('INPUT', { type: 'text', value: 'milk' }))).toBe(true)
    expect(hasTypedContent(element('INPUT', { type: 'text', value: '' }))).toBe(false)
    expect(hasTypedContent(element('TEXTAREA', { value: 'x' }))).toBe(true)
    expect(hasTypedContent(element('DIV', { isContentEditable: true, textContent: '  ' }))).toBe(false)
    expect(hasTypedContent(element('DIV', { isContentEditable: true, textContent: 'note' }))).toBe(true)
    expect(hasTypedContent(element('BUTTON', { role: 'combobox' }))).toBe(false)
  })

  it('counts a form that holds text, so Tab onto an empty field or a picker still keeps it', () => {
    const title = element('INPUT', { type: 'text', value: 'Call the bank' })
    const author = element('INPUT', { type: 'text', value: '' })
    const tick = element('INPUT', { type: 'checkbox', value: 'on' })
    const form = { querySelectorAll: () => [title, author, tick] }
    expect(hasTypedContent({ ...author, form })).toBe(true)
    expect(hasTypedContent({ ...element('BUTTON', { role: 'combobox' }), closest: () => form })).toBe(true)
    // A checkbox's value is not typed text.
    expect(hasTypedContent({ ...author, form: { querySelectorAll: () => [author, tick] } })).toBe(false)
  })
})

describe('formatCombo / comboText / comboAria', () => {
  it('speaks the platform', () => {
    expect(formatCombo('mod+k', false)).toEqual(['Ctrl', 'K'])
    expect(formatCombo('mod+k', true)).toEqual(['⌘', 'K'])
    expect(formatCombo('mod+shift+p', true)).toEqual(['⇧', '⌘', 'P'])
    expect(formatCombo('escape', false)).toEqual(['Esc'])
    expect(formatCombo('shift+?', false)).toEqual(['?'])
    expect(formatCombo('arrowdown', false)).toEqual(['↓'])
    expect(formatCombo('mod+enter', false)).toEqual(['Ctrl', 'Enter'])
    expect(formatCombo(',', false)).toEqual([','])
    // The desktop app's own way of writing it (Settings → Dock shortcut).
    expect(formatCombo('ctrl+alt+m', false)).toEqual(['Ctrl', 'Alt', 'M'])
    expect(formatCombo('win+x', false)).toEqual(['Win', 'X'])
  })

  it('writes one-line text and aria-keyshortcuts', () => {
    expect(comboText('mod+k', false)).toBe('Ctrl+K')
    expect(comboText('mod+k', true)).toBe('⌘K')
    expect(comboText('n', false)).toBe('N')
    expect(comboAria('mod+k', false)).toBe('Control+K')
    expect(comboAria('mod+k', true)).toBe('Meta+K')
    expect(comboAria(',', false)).toBe(',')
    expect(comboAria('escape', false)).toBe('Escape')
  })
})
