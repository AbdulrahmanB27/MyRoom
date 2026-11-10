import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/design/cn'
import { watchFirstPaint } from './firstPaint'
import { tellHost } from './host'

/** One of WebView2's editing entries for a text field, as the desktop app hands it over. */
interface HostItem {
  id?: number
  label?: string
  shortcut?: string
  enabled?: boolean
  separator?: boolean
}

/** The misspelt word under the right-click, and Windows' suggestions for it. */
interface Spelling {
  word: string
  suggestions: string[]
}

/** What the menu shows: a suggestion, "Add to dictionary", one of WebView2's entries, or a line. */
type MenuItem =
  | { kind: 'suggestion'; word: string }
  | { kind: 'learn'; word: string }
  | { kind: 'host'; id: number; label: string; shortcut?: string; enabled: boolean }
  | { kind: 'separator' }

interface OpenMenu {
  serial: number
  items: MenuItem[]
  x: number
  y: number
}

interface MenuHostWindow {
  /** What the desktop app calls to open a text field's menu (wallpaper.rs, `watch_page`). */
  __myroomMenu?: { open: (serial: number, items: HostItem[], spelling?: Spelling | null) => void }
}

const host = window as unknown as MenuHostWindow

function usable(item: MenuItem): boolean {
  return item.kind === 'suggestion' || item.kind === 'learn' || (item.kind === 'host' && item.enabled)
}

/** The next item the keys can land on, from `from` in `step`'s direction (`from` when none). */
function nextItem(items: MenuItem[], from: number, step: 1 | -1): number {
  for (let index = from + step; index >= 0 && index < items.length; index += step) {
    if (usable(items[index])) return index
  }
  return from
}

/** Suggestions first, then "Add to dictionary", then WebView2's editing entries. */
function menuItems(host: HostItem[], spelling?: Spelling | null): MenuItem[] {
  const items: MenuItem[] = []
  if (spelling) {
    for (const word of spelling.suggestions) items.push({ kind: 'suggestion', word })
    items.push({ kind: 'learn', word: spelling.word })
  }
  for (const item of host) {
    if (item.separator) {
      if (items.length > 0 && items[items.length - 1].kind !== 'separator') items.push({ kind: 'separator' })
    } else if (item.id !== undefined) {
      if (spelling && items.length > 0 && items[items.length - 1].kind === 'learn') items.push({ kind: 'separator' })
      items.push({ kind: 'host', id: item.id, label: item.label ?? '', shortcut: item.shortcut, enabled: Boolean(item.enabled) })
    }
  }
  while (items.length > 0 && items[items.length - 1].kind === 'separator') items.pop()
  return items
}

/**
 * A text field's menu on the desktop wallpaper — spelling suggestions,
 * cut, copy, paste — drawn here because the browser's own menu cannot
 * work over the desktop (a window of its own that Windows' input never
 * reaches the way the room's does). The desktop app takes the right-click
 * on a field, asks WebView2 for that field's editing entries and Windows'
 * spell checker for suggestions on the misspelt word it selected, and
 * hands both over (`window.__myroomMenu.open`). A suggestion is typed in
 * here, over the selected word (Ctrl+Z undoes it); an editing entry goes
 * back for WebView2 to carry out. Anywhere else — a browser, the
 * extension, Wallpaper Engine, the app's own window — nothing calls it,
 * and the browser's menu is the one that shows.
 */
export function HostContextMenu() {
  const [menu, setMenu] = useState<OpenMenu | null>(null)
  const [active, setActive] = useState(-1)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)
  const point = useRef({ x: 0, y: 0 })
  const open = useRef<OpenMenu | null>(null)
  const box = useRef<HTMLDivElement>(null)

  function close(pick: number) {
    const current = open.current
    if (!current) return
    open.current = null
    setMenu(null)
    setPlace(null)
    tellHost({ myroom: 'menu', serial: current.serial, pick })
  }

  function choose(item: MenuItem | undefined) {
    if (!item || !usable(item)) return close(-1)
    if (item.kind === 'host') return close(item.id)
    close(-1)
    // The misspelt word is still selected in the field (the menu never takes
    // the focus): typed over, like typing would, so Undo takes it back.
    if (item.kind === 'suggestion') document.execCommand('insertText', false, item.word)
    else if (item.kind === 'learn') tellHost({ myroom: 'learn', word: item.word })
  }

  // This component is the page's one mount of the desktop host (it sits in
  // RuntimeProvider), so it also reports the page's first real frame: a
  // wallpaper window waits hidden for it (src/core/desktop/firstPaint.ts).
  useEffect(() => watchFirstPaint(), [])

  // Where it opens: the right-click's own point (the page hears the click
  // before the app asks for the menu).
  useEffect(() => {
    const remember = (event: MouseEvent) => {
      point.current = { x: event.clientX, y: event.clientY }
    }
    window.addEventListener('contextmenu', remember, true)
    const bridge = {
      open: (serial: number, items: HostItem[], spelling?: Spelling | null) => {
        if (open.current) tellHost({ myroom: 'menu', serial: open.current.serial, pick: -1 })
        const next = { serial, items: menuItems(items, spelling), ...point.current }
        open.current = next
        setMenu(next)
        setActive(-1)
      },
    }
    host.__myroomMenu = bridge
    return () => {
      window.removeEventListener('contextmenu', remember, true)
      if (host.__myroomMenu === bridge) delete host.__myroomMenu
    }
  }, [])

  // While open it owns the keys and closes on anything else: arrows move,
  // Enter picks, Escape and Tab close — held back from the field (no new
  // line) and from the app's Escape ladder (the overlay stays open).
  useEffect(() => {
    if (!menu) return
    const items = menu.items
    const onKey = (event: KeyboardEvent) => {
      if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab', 'Home', 'End'].includes(event.key)) {
        event.preventDefault()
        event.stopPropagation()
      }
      if (event.key === 'ArrowDown') setActive((index) => nextItem(items, index, 1))
      else if (event.key === 'ArrowUp') setActive((index) => nextItem(items, index < 0 ? items.length : index, -1))
      else if (event.key === 'Home') setActive(nextItem(items, -1, 1))
      else if (event.key === 'End') setActive(nextItem(items, items.length, -1))
      else if (event.key === 'Enter') choose(active >= 0 ? items[active] : undefined)
      else if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) close(-1)
    }
    const onPointer = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) close(-1)
    }
    const onAway = () => close(-1)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('wheel', onAway, true)
    window.addEventListener('resize', onAway)
    document.addEventListener('visibilitychange', onAway)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('wheel', onAway, true)
      window.removeEventListener('resize', onAway)
      document.removeEventListener('visibilitychange', onAway)
    }
    // `close` and `choose` read refs and state setters only; `active` is what Enter picks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu, active])

  // Kept on screen: flipped left or up where it would run off an edge.
  useLayoutEffect(() => {
    if (!menu || !box.current) return
    const { width, height } = box.current.getBoundingClientRect()
    const margin = 8
    const left = menu.x + width + margin > window.innerWidth ? Math.max(margin, menu.x - width) : menu.x
    const top = menu.y + height + margin > window.innerHeight ? Math.max(margin, menu.y - height) : menu.y
    setPlace({ left, top })
  }, [menu])

  if (!menu) return null
  return createPortal(
    <div
      ref={box}
      role="menu"
      aria-label="Text field"
      className="fixed z-[100] max-w-80 min-w-48 rounded-control border border-line bg-surface py-1 text-sm text-ink shadow-lift"
      style={{ left: place?.left ?? menu.x, top: place?.top ?? menu.y, visibility: place ? 'visible' : 'hidden' }}
    >
      {menu.items.map((item, index) =>
        item.kind === 'separator' ? (
          <div key={`separator-${index}`} role="separator" className="my-1 h-px bg-line" />
        ) : (
          <button
            key={`${item.kind}-${index}`}
            type="button"
            role="menuitem"
            aria-disabled={!usable(item)}
            // Load-bearing: the field keeps its focus and the misspelt word
            // its selection, which is what a suggestion replaces.
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => usable(item) && setActive(index)}
            onClick={() => usable(item) && choose(item)}
            className={cn(
              'flex w-full items-center justify-between gap-6 px-3 py-1.5 text-left',
              usable(item) ? 'text-ink' : 'cursor-default text-ink-soft/50',
              item.kind === 'suggestion' && 'font-semibold',
              index === active && 'bg-surface-2',
            )}
          >
            <span className="truncate">
              {item.kind === 'suggestion' ? item.word : item.kind === 'learn' ? 'Add to dictionary' : item.label}
            </span>
            {item.kind === 'host' && item.shortcut && <span className="shrink-0 text-xs text-ink-soft">{item.shortcut}</span>}
          </button>
        ),
      )}
      {menu.items.length === 0 && <p className="px-3 py-1.5 text-ink-soft">No suggestions</p>}
    </div>,
    document.body,
  )
}
