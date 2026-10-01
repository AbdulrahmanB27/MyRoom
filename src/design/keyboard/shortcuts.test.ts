import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  activeShortcutGroups,
  handleKeydown,
  registerEscapeLayer,
  registerShortcut,
  registerUnsavedGuard,
  type KeydownLike,
} from './shortcuts'

// The dispatcher's decisions, driven with plain objects (no DOM). Combos
// here avoid 'mod' so the result doesn't depend on the test machine.

let cleanups: Array<() => void> = []
afterEach(() => {
  cleanups.forEach((off) => off())
  cleanups = []
})

function shortcut(combo: string | string[], options: Partial<Parameters<typeof registerShortcut>[0]> = {}) {
  const handler = vi.fn()
  cleanups.push(registerShortcut({ combo, handler, label: String(combo), ...options }))
  return handler
}

function layer(level: Parameters<typeof registerEscapeLayer>[0]) {
  const run = vi.fn()
  cleanups.push(registerEscapeLayer(level, run))
  return run
}

function press(key: string, extra: Partial<KeydownLike> = {}) {
  const event = {
    key,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    target: { tagName: 'BODY' },
    repeat: false,
    isComposing: false,
    defaultPrevented: false,
    preventDefault: vi.fn(),
    ...extra,
  }
  handleKeydown(event)
  return event
}

const field = (value = '') => ({ tagName: 'INPUT', type: 'text', value, blur: vi.fn(), getAttribute: () => null })
const button = () => ({ tagName: 'BUTTON', blur: vi.fn(), getAttribute: () => null })

describe('shortcuts', () => {
  it('runs the match and claims the key', () => {
    const quickAdd = shortcut('n')
    const event = press('n')
    expect(quickAdd).toHaveBeenCalledOnce()
    expect(event.preventDefault).toHaveBeenCalled()
  })

  it('lets a view override the shell, and the latest registration win within a scope', () => {
    const shell = shortcut('n')
    const view = shortcut('n', { scope: 'view' })
    shortcut('n') // a later shell binding still loses to the view
    press('n')
    expect(view).toHaveBeenCalledOnce()
    expect(shell).not.toHaveBeenCalled()

    const later = shortcut('n', { scope: 'view' })
    press('n')
    expect(later).toHaveBeenCalledOnce()
    expect(view).toHaveBeenCalledOnce()
  })

  it('keeps single keys out of text fields, even with allowInInputs', () => {
    const search = shortcut('/', { allowInInputs: true })
    const event = press('/', { target: field() })
    expect(search).not.toHaveBeenCalled()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it('fires modifier combos in text fields only with allowInInputs', () => {
    const save = shortcut('ctrl+s', { allowInInputs: true })
    const other = shortcut('ctrl+e')
    press('s', { ctrlKey: true, target: field('x') })
    press('e', { ctrlKey: true, target: field('x') })
    expect(save).toHaveBeenCalledOnce()
    expect(other).not.toHaveBeenCalled()
  })

  it('ignores repeats, IME composition and handled events', () => {
    const quickAdd = shortcut('n')
    press('n', { repeat: true })
    press('n', { isComposing: true })
    press('Process')
    press('n', { defaultPrevented: true })
    expect(quickAdd).not.toHaveBeenCalled()
  })

  it('goes quiet under a dialog, except what the dialog itself registered with allowInInputs', () => {
    const before = shortcut('ctrl+k', { allowInInputs: true })
    const plain = shortcut('n')
    layer('dialog')
    const inside = shortcut('ctrl+enter', { allowInInputs: true })
    const insidePlain = shortcut('x')
    press('k', { ctrlKey: true })
    press('n')
    press('x')
    press('Enter', { ctrlKey: true })
    expect(before).not.toHaveBeenCalled()
    expect(plain).not.toHaveBeenCalled()
    expect(insidePlain).not.toHaveBeenCalled()
    expect(inside).toHaveBeenCalledOnce()
  })

  it("still claims an app's modifier combo under a dialog, so the browser's own doesn't run", () => {
    const save = shortcut('ctrl+s', { allowInInputs: true, scope: 'view' })
    layer('dialog')
    const held = press('s', { ctrlKey: true })
    expect(save).not.toHaveBeenCalled()
    expect(held.preventDefault).toHaveBeenCalled()
    // A plain key the dialog doesn't own is left alone.
    shortcut('n')
    expect(press('n').preventDefault).not.toHaveBeenCalled()
  })
})

describe('the Escape ladder', () => {
  it('closes the latest dialog first, even from a filled field', () => {
    const overlay = layer('shell')
    const first = layer('dialog')
    const second = layer('dialog')
    const input = field('half-typed')
    const event = press('Escape', { target: input })
    expect(second).toHaveBeenCalledOnce()
    expect(first).not.toHaveBeenCalled()
    expect(overlay).not.toHaveBeenCalled()
    expect(input.blur).not.toHaveBeenCalled()
    expect(event.preventDefault).toHaveBeenCalled()
  })

  it('lets an editor take Escape before fields and views', () => {
    const view = layer('view')
    const editor = layer('editor')
    press('Escape', { target: field('52.1') })
    expect(editor).toHaveBeenCalledOnce()
    expect(view).not.toHaveBeenCalled()
  })

  it('only leaves a field that holds text, keeping it', () => {
    const overlay = layer('shell')
    const input = field('milk')
    const event = press('Escape', { target: input })
    expect(input.blur).toHaveBeenCalledOnce()
    expect(overlay).not.toHaveBeenCalled()
    expect(event.preventDefault).toHaveBeenCalled()
  })

  it('leaves an empty field and goes on: view before shell', () => {
    const overlay = layer('shell')
    const detail = layer('view')
    const input = field('')
    press('Escape', { target: input })
    expect(input.blur).toHaveBeenCalledOnce()
    expect(detail).toHaveBeenCalledOnce()
    expect(overlay).not.toHaveBeenCalled()
    press('Escape')
    expect(overlay).not.toHaveBeenCalled() // the view layer is still registered
  })

  it('closes the shell layer when nothing nearer applies', () => {
    const overlay = layer('shell')
    press('Escape', { target: button() })
    expect(overlay).toHaveBeenCalledOnce()
  })

  it('otherwise blurs whatever has focus, and leaves the page alone', () => {
    const focused = button()
    expect(press('Escape', { target: focused }).preventDefault).toHaveBeenCalled()
    expect(focused.blur).toHaveBeenCalledOnce()
    expect(press('Escape').preventDefault).not.toHaveBeenCalled()
  })

  it('ignores a held Escape and Escape chords', () => {
    const overlay = layer('shell')
    press('Escape', { repeat: true })
    press('Escape', { ctrlKey: true })
    expect(overlay).not.toHaveBeenCalled()
  })

  it('stops once a layer unregisters', () => {
    const run = vi.fn()
    const off = registerEscapeLayer('shell', run)
    off()
    press('Escape')
    expect(run).not.toHaveBeenCalled()
  })
})

describe('activeShortcutGroups', () => {
  it('groups view keys first and leaves out what a nearer shortcut shadows', () => {
    shortcut('?', { label: 'Keyboard shortcuts' })
    shortcut(['ctrl+k', '/'], { label: 'Search everything' })
    shortcut('n', { label: 'Quick add' })
    shortcut('1', { label: 'Ideas', group: 'Go to' })
    shortcut('n', { label: 'New idea', scope: 'view' })
    shortcut('/', { label: 'Search ideas', scope: 'view' })
    expect(activeShortcutGroups().map((group) => [group.title, group.shortcuts.map((item) => [item.label, item.keys])])).toEqual([
      ['This view', [['New idea', ['n']], ['Search ideas', ['/']]]],
      ['Everywhere', [['Keyboard shortcuts', ['?']], ['Search everything', ['ctrl+k']]]],
      ['Go to', [['Ideas', ['1']]]],
    ])
  })

  it('lets a rung decline, and the ladder goes on to the next one', () => {
    const shell = layer('shell')
    cleanups.push(registerEscapeLayer('view', () => false))
    const event = press('Escape')
    expect(shell).toHaveBeenCalledOnce()
    expect(event.preventDefault).toHaveBeenCalled()
  })

  it('holds back a key that leaves while unsaved work has not been warned about', () => {
    let warned = false
    const guard = { dirty: () => true, warned: () => warned, warn: vi.fn(() => (warned = true)) }
    cleanups.push(registerUnsavedGuard(guard))
    const settings = shortcut(',', { leaves: true })
    const quickAdd = shortcut('n')

    const first = press(',')
    expect(guard.warn).toHaveBeenCalledOnce()
    expect(settings).not.toHaveBeenCalled()
    expect(first.preventDefault).toHaveBeenCalled() // claimed, not passed on to the browser

    press(',') // warned: the second press leaves
    expect(settings).toHaveBeenCalledOnce()

    press('n') // a key that doesn't leave is never held
    expect(quickAdd).toHaveBeenCalledOnce()
  })

  it('never holds a leaving key for clean work', () => {
    cleanups.push(registerUnsavedGuard({ dirty: () => false, warned: () => false, warn: vi.fn() }))
    const settings = shortcut(',', { leaves: true })
    press(',')
    expect(settings).toHaveBeenCalledOnce()
  })
})
