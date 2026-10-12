import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'

/**
 * Drag to reorder, one shared way: any list of items with ids — a column
 * of rows, a row of chips, cards that wrap into columns. The dragged item
 * follows the pointer and the others make room as it passes them; the
 * new order is handed over once, on release. The arrow keys move a
 * focused handle's item one place at a time. A press that never moves
 * past `DRAG_THRESHOLD_PX` stays a click.
 *
 * The caller renders `order` (the live order while dragging, then the
 * dropped order until its own ids catch up), spreads `itemProps(id)` on
 * each item's outer element and `handleProps(id)` on what is grabbed —
 * a grip, or the whole item.
 */

/** How far a press must travel before it is a drag rather than a click. */
export const DRAG_THRESHOLD_PX = 4
/** The click a drop makes comes right after it; one later than this is a real click. */
const DROP_CLICK_MS = 400

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** `list` with the item at `from` moved to `to`. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/**
 * Where the dragged item (at `from`, laid out at `boxes[from]`) belongs with
 * the pointer at (x, y). It passes a neighbour once the pointer crosses
 * that neighbour's middle — down a column by y, along a row by x — so a
 * taller or wider neighbour can't make it flicker back and forth.
 */
export function reorderTarget(boxes: readonly Box[], from: number, x: number, y: number): number {
  const self = boxes[from]
  if (!self) return from
  const centre = (box: Box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 })
  const own = centre(self)
  for (let index = 0; index < boxes.length; index++) {
    const box = boxes[index]
    if (index === from || x < box.left || x > box.left + box.width || y < box.top || y > box.top + box.height) continue
    const middle = centre(box)
    const vertical = Math.abs(middle.y - own.y) >= Math.abs(middle.x - own.x)
    const along = vertical ? y - middle.y : x - middle.x
    return (index > from ? along > 0 : along < 0) ? index : from
  }
  return from
}

interface Grab {
  id: string
  pointerId: number
  startX: number
  startY: number
  /** Where in the item it was taken hold of. */
  grabX: number
  grabY: number
  pointerX: number
  pointerY: number
  moved: boolean
  order: string[]
  /** The translate applied to the item so it follows the pointer. */
  offsetX: number
  offsetY: number
}

/** Puts the grabbed item under the pointer, wherever its slot is laid out now. */
function followPointer(current: Grab | null, elements: Map<string, HTMLElement>) {
  const element = current && elements.get(current.id)
  if (!current || !element) return
  const rect = element.getBoundingClientRect()
  const slotLeft = rect.left - current.offsetX
  const slotTop = rect.top - current.offsetY
  current.offsetX = current.pointerX - current.grabX - slotLeft
  current.offsetY = current.pointerY - current.grabY - slotTop
  element.style.transform = `translate(${current.offsetX}px, ${current.offsetY}px)`
}

/**
 * A drop's release makes a click — on whatever the pointer ended over, or
 * on the card holding both — and it must not open anything. The next click
 * anywhere within a moment is swallowed before any page handler sees it.
 */
function swallowDropClick() {
  const swallow = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('click', swallow, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), DROP_CLICK_MS)
}

export interface DragReorderOptions {
  ids: readonly string[]
  onReorder: (ids: string[]) => void
  /** No dragging, no arrow keys (a list sorted some other way). */
  disabled?: boolean
}

export function useDragReorder({ ids, onReorder, disabled = false }: DragReorderOptions) {
  const elements = useRef(new Map<string, HTMLElement>())
  const grab = useRef<Grab | null>(null)
  const [live, setLive] = useState<{ id: string; order: string[] } | null>(null)
  // Dropped, waiting for the caller's ids to follow (or to change some other way).
  const [dropped, setDropped] = useState<string[] | null>(null)
  const idsKey = ids.join('\n')
  useEffect(() => setDropped(null), [idsKey])

  const order = live?.order ?? dropped ?? [...ids]

  // A move to a new place re-renders the list: follow again once it is laid out.
  useLayoutEffect(() => followPointer(grab.current, elements.current), [live])

  // The drag is followed at the window, not on the grip: when the dragged
  // item moves down past a neighbour, React moves its node, and Chromium
  // takes the grip's pointer capture away with it — the drag froze mid-way
  // and its release was never heard. The window hears a pointer anywhere.
  // These read the latest render through refs: they outlive the one that set them.
  const latest = useRef({ onReorder, idsKey })
  latest.current = { onReorder, idsKey }
  const listening = useRef<(() => void) | null>(null)
  useEffect(() => () => listening.current?.(), [])

  function end(commit: boolean) {
    listening.current?.()
    listening.current = null
    const current = grab.current
    grab.current = null
    if (!current) return
    const element = elements.current.get(current.id)
    if (element) element.style.transform = ''
    if (!current.moved) return
    swallowDropClick()
    setLive(null)
    if (commit && current.order.join('\n') !== latest.current.idsKey) {
      setDropped(current.order)
      latest.current.onReorder(current.order)
    }
  }

  function pointerMove(event: PointerEvent) {
    const current = grab.current
    if (!current || event.pointerId !== current.pointerId) return
    // The button came up where the window couldn't hear it: the drag is over.
    if (event.buttons === 0) return end(true)
    current.pointerX = event.clientX
    current.pointerY = event.clientY
    if (!current.moved) {
      if (Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < DRAG_THRESHOLD_PX) return
      current.moved = true
      setLive({ id: current.id, order: current.order })
    }
    const boxes = current.order.map((id): Box => {
      const rect = elements.current.get(id)?.getBoundingClientRect()
      if (!rect) return { left: 0, top: 0, width: 0, height: 0 }
      // The dragged item's slot, not where it is being carried.
      const [dx, dy] = id === current.id ? [current.offsetX, current.offsetY] : [0, 0]
      return { left: rect.left - dx, top: rect.top - dy, width: rect.width, height: rect.height }
    })
    const from = current.order.indexOf(current.id)
    const to = reorderTarget(boxes, from, event.clientX, event.clientY)
    if (to !== from) {
      current.order = moveItem(current.order, from, to)
      setLive({ id: current.id, order: current.order })
    } else {
      followPointer(current, elements.current)
    }
  }

  function pointerDown(event: ReactPointerEvent<HTMLElement>, id: string) {
    if (disabled || event.button !== 0) return
    const element = elements.current.get(id)
    if (!element) return
    const rect = element.getBoundingClientRect()
    listening.current?.()
    grab.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      grabX: event.clientX - rect.left,
      grabY: event.clientY - rect.top,
      pointerX: event.clientX,
      pointerY: event.clientY,
      moved: false,
      order: order.slice(),
      offsetX: 0,
      offsetY: 0,
    }
    const pointerId = event.pointerId
    const move = (moved: PointerEvent) => pointerMove(moved)
    const up = (released: PointerEvent) => released.pointerId === pointerId && end(true)
    const cancel = (cancelled: PointerEvent) => cancelled.pointerId === pointerId && end(false)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    listening.current = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
  }

  function keyDown(event: KeyboardEvent<HTMLElement>, id: string) {
    if (disabled) return
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    const from = order.indexOf(id)
    const to = Math.min(Math.max(from + step, 0), order.length - 1)
    if (to === from) return
    const next = moveItem(order, from, to)
    setDropped(next)
    onReorder(next)
  }

  return {
    /** The ids in the order to render them. */
    order,
    /** The item being dragged, if any — for a lifted look. */
    draggingId: live?.id ?? null,
    itemProps: (id: string) => ({
      ref: (element: HTMLElement | null) => {
        if (element) elements.current.set(id, element)
        else elements.current.delete(id)
      },
      'data-dragging': live?.id === id ? '' : undefined,
    }),
    handleProps: (id: string) =>
      disabled
        ? {}
        : {
            onPointerDown: (event: ReactPointerEvent<HTMLElement>) => pointerDown(event, id),
            onKeyDown: (event: KeyboardEvent<HTMLElement>) => keyDown(event, id),
            // The page must not scroll or select text under a drag.
            style: { touchAction: 'none' as const, userSelect: 'none' as const },
          },
  }
}
