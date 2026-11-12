import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import {
  comboIdentity,
  hasTypedContent,
  isTypingTarget,
  matchCombo,
  parseCombo,
  usesModifier,
  type KeyCombo,
  type KeyEventLike,
} from './keymap'
import { isMac } from './platform'
import { useSectionColumn } from '../sectionColumn'

/**
 * The app's keyboard: one window listener (useKeyboardDispatcher, mounted
 * once per shell) and a small store of what is registered right now.
 *
 * Shortcuts (useShortcut / useShortcuts) live in two scopes: 'view' — a
 * module view's own keys — wins over 'shell' — the hub's global keys;
 * within a scope the most recently registered wins, so a view opened
 * later (a detail over its list) overrides. Single keys never fire while
 * typing; Ctrl/⌘/Alt combos fire in fields only when they ask to
 * (allowInInputs). While a dialog is open nothing fires but what that
 * dialog registered itself with allowInInputs.
 *
 * Escape is not a shortcut but a ladder — one step back per press, the
 * first that applies (useEscapeLayer registers the rungs):
 *   1. the latest open 'dialog' (Modal)
 *   2. an 'editor' (the room editor: cancel, guarding unsaved work)
 *   3. a focused text field: one with text — or in a form that holds
 *      text — is only left, keeping it; an empty one is left and the
 *      ladder goes on
 *   4. the 'view' layers, latest first (a detail view back to its list,
 *      a guard over unsaved work)
 *   5. the 'shell' layers, latest first (close a room overlay, leave to Home)
 *   6. otherwise whatever has focus is blurred.
 * A view or shell rung can decline (return false) and the ladder goes on
 * — an unsaved-work guard does, once its warning has been seen.
 *
 * Unsaved work (useUnsavedEscape) also holds back the shortcuts that
 * leave the view (`leaves`: search, the digits, Settings…): the first
 * press warns, as Escape does, and a second within a few seconds leaves.
 *
 * Components that use Escape themselves (an open dropdown) call
 * preventDefault in their own onKeyDown: the listener runs in the bubble
 * phase and skips handled events. Keys arrive as event.key only — see
 * keymap.ts.
 */

export type ShortcutScope = 'view' | 'shell'
export type EscapeLevel = 'dialog' | 'editor' | 'view' | 'shell'

export interface ShortcutOptions {
  /** What it does, for the help sheet: 'Search everything', 'New idea'. */
  label: string
  /** Help-sheet heading; defaults to 'This view' ('view' scope) or 'Everywhere' ('shell'). */
  group?: string
  /** 'view' for a module's own keys (wins), 'shell' for the hub's global ones. Default 'shell'. */
  scope?: ShortcutScope
  /** Ctrl/⌘/Alt combos fire in text fields (and inside a dialog that registered them) only with this. */
  allowInInputs?: boolean
  /** Off unregisters it — and drops it from the help sheet. Default true. */
  enabled?: boolean
  /** It navigates away: with unsaved work open, the first press only warns (see the top of this file). */
  leaves?: boolean
}

export interface ShortcutBinding extends ShortcutOptions {
  /** One combo or several for the same action: 'mod+k', ['mod+k', '/']. See keymap.ts. */
  combo: string | string[]
  handler: (event: KeyboardEvent) => void
}

interface ShortcutEntry {
  /** Registration sequence, shared with escape layers — later is larger. */
  id: number
  keys: string[]
  combos: KeyCombo[]
  label: string
  group: string
  scope: ShortcutScope
  allowInInputs: boolean
  leaves: boolean
  run: (event: KeyboardEvent) => void
}

/**
 * An Escape rung's answer: false declines the press and the ladder goes
 * on; anything else (a navigate()'s promise too) takes it.
 */
export type EscapeRun = () => boolean | void | Promise<unknown>

interface EscapeLayer {
  id: number
  level: EscapeLevel
  run: EscapeRun
}

/** Work a leave would throw away, as useUnsavedEscape reports it. */
export interface UnsavedGuard {
  dirty: () => boolean
  /** Its warning is showing: the next leave goes ahead. */
  warned: () => boolean
  warn: () => void
}

let nextId = 1
let shortcuts: readonly ShortcutEntry[] = []
let layers: readonly EscapeLayer[] = []
let guards: readonly UnsavedGuard[] = []
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((listener) => listener())
}

/** Register one shortcut outside React; returns its unregister. Prefer useShortcut in components. */
export function registerShortcut(binding: Omit<ShortcutBinding, 'enabled'>): () => void {
  const keys = Array.isArray(binding.combo) ? binding.combo : [binding.combo]
  const scope = binding.scope ?? 'shell'
  const entry: ShortcutEntry = {
    id: nextId++,
    keys,
    combos: keys.map(parseCombo),
    label: binding.label,
    group: binding.group ?? (scope === 'view' ? 'This view' : 'Everywhere'),
    scope,
    allowInInputs: binding.allowInInputs ?? false,
    leaves: binding.leaves ?? false,
    run: binding.handler,
  }
  shortcuts = [...shortcuts, entry]
  emit()
  return () => {
    shortcuts = shortcuts.filter((candidate) => candidate !== entry)
    emit()
  }
}

/** Register one Escape rung outside React; returns its unregister. Prefer useEscapeLayer. */
export function registerEscapeLayer(level: EscapeLevel, run: EscapeRun): () => void {
  const layer: EscapeLayer = { id: nextId++, level, run }
  layers = [...layers, layer]
  return () => {
    layers = layers.filter((candidate) => candidate !== layer)
  }
}

function latestLayer(level: EscapeLevel): EscapeLayer | undefined {
  for (let index = layers.length - 1; index >= 0; index--) if (layers[index].level === level) return layers[index]
  return undefined
}

/** Register unsaved work outside React; returns its unregister. Prefer useUnsavedEscape. */
export function registerUnsavedGuard(guard: UnsavedGuard): () => void {
  guards = [...guards, guard]
  return () => {
    guards = guards.filter((candidate) => candidate !== guard)
  }
}

/**
 * Before a shortcut leaves the view: true (and the warnings show) when
 * unsaved work hasn't been warned about yet — the press is held back.
 */
function holdForUnsaved(): boolean {
  const unwarned = guards.filter((guard) => guard.dirty() && !guard.warned())
  unwarned.forEach((guard) => guard.warn())
  return unwarned.length > 0
}

/** Who answers a key first: every 'view' shortcut (latest first), then every 'shell' one. */
function byPrecedence(entries: readonly ShortcutEntry[]): ShortcutEntry[] {
  const latestFirst = [...entries].reverse()
  return [...latestFirst.filter((entry) => entry.scope === 'view'), ...latestFirst.filter((entry) => entry.scope === 'shell')]
}

interface FocusableLike {
  tagName?: string
  blur?: () => void
}

/** The focused element a key was aimed at — nothing when that is the page itself. */
function focusedElement(target: unknown): FocusableLike | undefined {
  if (!target || typeof target !== 'object') return undefined
  const element = target as FocusableLike
  const tag = element.tagName?.toUpperCase()
  if (!tag || tag === 'BODY' || tag === 'HTML' || typeof element.blur !== 'function') return undefined
  return element
}

/** Walk the Escape ladder (see the top of this file); true when a rung took the press. */
function runEscape(target: unknown): boolean {
  const modal = latestLayer('dialog') ?? latestLayer('editor')
  if (modal) {
    modal.run()
    return true
  }
  const focused = focusedElement(target)
  let left = false
  if (focused && isTypingTarget(focused)) {
    const keepText = hasTypedContent(focused)
    focused.blur?.()
    if (keepText) return true
    left = true
  }
  for (const level of ['view', 'shell'] as const) {
    for (let index = layers.length - 1; index >= 0; index--) {
      const layer = layers[index]
      if (layer.level === level && layer.run() !== false) return true
    }
  }
  if (focused && !left) {
    focused.blur?.()
    return true
  }
  return left
}

/** What the dispatcher reads from a keydown; a real KeyboardEvent fits. */
export interface KeydownLike extends KeyEventLike {
  target: unknown
  repeat: boolean
  isComposing: boolean
  defaultPrevented: boolean
  preventDefault: () => void
}

/** The dispatcher's whole decision for one keydown. Exported for tests; the app goes through useKeyboardDispatcher. */
export function handleKeydown(event: KeydownLike): void {
  if (event.defaultPrevented || event.isComposing || typeof event.key !== 'string' || event.key === 'Process') return
  if (event.key === 'Escape') {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    if (runEscape(event.target)) event.preventDefault()
    return
  }
  if (event.repeat) return
  const typing = isTypingTarget(event.target)
  const dialog = latestLayer('dialog')
  for (const entry of byPrecedence(shortcuts)) {
    const combo = entry.combos.find((candidate) => matchCombo(event, candidate, isMac))
    if (!combo) continue
    // An open dialog owns the keyboard: only what it registered itself
    // (after it opened) and asked for in fields may still fire. A combo
    // the app owns is still claimed — Ctrl+S under the shortcut sheet
    // must not open the browser's "Save page" instead.
    if (dialog && !(entry.allowInInputs && entry.id > dialog.id)) {
      if (usesModifier(combo)) event.preventDefault()
      continue
    }
    if (typing && !(entry.allowInInputs && usesModifier(combo))) continue
    event.preventDefault()
    if (entry.leaves && holdForUnsaved()) return
    entry.run(event as unknown as KeyboardEvent)
    return
  }
}

function onWindowKeydown(event: KeyboardEvent) {
  handleKeydown(event)
}

let dispatchers = 0

/**
 * The one window 'keydown' listener. Bubble phase, so a component's own
 * onKeyDown runs first and can claim a key with preventDefault. Every
 * shell mounts it (RuntimeProvider); mounting twice still listens once.
 */
export function useKeyboardDispatcher(): void {
  useEffect(() => {
    if (dispatchers++ === 0) window.addEventListener('keydown', onWindowKeydown)
    return () => {
      if (--dispatchers === 0) window.removeEventListener('keydown', onWindowKeydown)
    }
  }, [])
}

/**
 * Several shortcuts from one component — for a list whose length varies
 * (one per module). Handlers may change every render; the registration
 * only changes when combos, labels, groups, scopes or flags do.
 */
export function useShortcuts(bindings: ShortcutBinding[]): void {
  // A module's copy standing beside its main column (design/sectionColumn) leaves the view's keys to the main one.
  const quiet = useSectionColumn()?.side ?? false
  const live = quiet
    ? bindings.map((binding) => (binding.scope === 'view' ? { ...binding, enabled: false } : binding))
    : bindings
  const latest = useRef(live)
  useLayoutEffect(() => {
    latest.current = live
  })
  const signature = JSON.stringify(
    live.map(({ combo, label, group, scope, allowInInputs, enabled, leaves }) => [
      combo,
      label,
      group ?? '',
      scope ?? 'shell',
      allowInInputs ?? false,
      enabled ?? true,
      leaves ?? false,
    ]),
  )
  useEffect(() => {
    const unregister = latest.current.map((binding, index) =>
      binding.enabled === false
        ? undefined
        : registerShortcut({ ...binding, handler: (event) => latest.current[index]?.handler(event) }),
    )
    return () => unregister.forEach((off) => off?.())
  }, [signature])
}

/**
 * A keyboard shortcut while the component is mounted:
 *   useShortcut('n', focusCapture, { label: 'New idea', scope: 'view' })
 *   useShortcut('mod+s', save, { label: 'Save', allowInInputs: true })
 */
export function useShortcut(
  combo: string | string[],
  handler: (event: KeyboardEvent) => void,
  options: ShortcutOptions,
): void {
  useShortcuts([{ combo, handler, ...options }])
}

/**
 * A rung on the Escape ladder while `active` (see the top of this file):
 *   useEscapeLayer(open, onClose, { level: 'dialog' })       — Modal
 *   useEscapeLayer(true, backToList, { level: 'view' })      — a detail view
 * A 'view' or 'shell' rung may return false to let the press go on.
 * Registered in a layout effect so a dialog's layer precedes the
 * shortcuts its children register in the same commit (they count as
 * the dialog's own).
 */
export function useEscapeLayer(active: boolean, onEscape: EscapeRun, { level }: { level: EscapeLevel }): void {
  const latest = useRef(onEscape)
  useLayoutEffect(() => {
    latest.current = onEscape
  })
  useLayoutEffect(() => {
    if (!active) return
    return registerEscapeLayer(level, () => latest.current())
  }, [active, level])
}

export interface ActiveShortcut {
  id: number
  /** Combo strings as registered ('mod+k', '/'); format them with comboParts. */
  keys: string[]
  label: string
}

export interface ShortcutGroup {
  title: string
  shortcuts: ActiveShortcut[]
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot() {
  return shortcuts
}

/**
 * What is registered right now, grouped for the help sheet: view groups
 * first, then the shell's, each in registration order. Keys a nearer
 * shortcut shadows (the shell's 'n' under a module's own 'n') are left
 * out — the sheet shows what a key does here.
 */
function groupShortcuts(entries: readonly ShortcutEntry[]): ShortcutGroup[] {
  const claimed = new Set<string>()
  const liveKeys = new Map<ShortcutEntry, string[]>()
  for (const entry of byPrecedence(entries)) {
    const keys = entry.keys.filter((_, index) => !claimed.has(comboIdentity(entry.combos[index])))
    if (keys.length > 0) liveKeys.set(entry, keys)
    entry.combos.forEach((combo) => claimed.add(comboIdentity(combo)))
  }
  const groups = new Map<string, ShortcutGroup>()
  const ordered = [...entries.filter((entry) => entry.scope === 'view'), ...entries.filter((entry) => entry.scope === 'shell')]
  for (const entry of ordered) {
    const keys = liveKeys.get(entry)
    if (!keys) continue
    const group = groups.get(entry.group) ?? { title: entry.group, shortcuts: [] }
    group.shortcuts.push({ id: entry.id, keys, label: entry.label })
    groups.set(entry.group, group)
  }
  return [...groups.values()]
}

/** The same grouping outside React (tests, debugging). */
export function activeShortcutGroups(): ShortcutGroup[] {
  return groupShortcuts(shortcuts)
}

/** The registered shortcuts, grouped — re-renders as views mount and unmount. */
export function useActiveShortcuts(): ShortcutGroup[] {
  const entries = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return useMemo(() => groupShortcuts(entries), [entries])
}
