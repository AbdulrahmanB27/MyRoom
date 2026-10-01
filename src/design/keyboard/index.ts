/**
 * The keyboard layer. Shells mount the dispatcher (RuntimeProvider);
 * everything else registers what it answers to while it is mounted:
 *
 *   useShortcut('n', focusCapture, { label: 'New idea', scope: 'view' })
 *   useShortcut('/', focusSearch, { label: 'Search ideas', scope: 'view' })
 *   useShortcut('mod+enter', save, { label: 'Save', scope: 'view', allowInInputs: true })
 *   useEscapeLayer(true, backToList, { level: 'view' })
 *   const confirming = useUnsavedEscape({ dirty, onLeave: backToList, onSave: save })
 *
 * Rules (precedence, typing, dialogs, the Escape ladder) are at the top
 * of shortcuts.ts; combo syntax and matching in keymap.ts. Show a key in
 * the UI with <Kbd>/<KbdCombo> (design/components) or comboText() in a
 * data-tip.
 */
export {
  useActiveShortcuts,
  useEscapeLayer,
  useKeyboardDispatcher,
  useShortcut,
  useShortcuts,
  type ActiveShortcut,
  type EscapeLevel,
  type ShortcutBinding,
  type ShortcutGroup,
  type ShortcutOptions,
  type ShortcutScope,
} from './shortcuts'
export { useUnsavedEscape, type UnsavedEscapeOptions } from './useUnsavedEscape'
export { comboAria, comboParts, comboText, isMac } from './platform'
export { isTypingTarget } from './keymap'
