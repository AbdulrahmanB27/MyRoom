import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../cn'
import { mergeRefs } from '../mergeRefs'

/**
 * The tokens a popover carries over from the control that opened it. It
 * is drawn on document.body, outside the room overlay, glass or pinned
 * paper whose rules re-point these, so without them a calendar opened
 * from a field on neutral glass would come up in the theme's own paper.
 */
const CARRIED_TOKENS = [
  '--color-surface',
  '--color-surface-2',
  '--color-canvas',
  '--color-ink',
  '--color-ink-soft',
  '--color-ink-faint',
  '--color-line',
  '--color-line-strong',
  '--color-focus',
  '--color-danger',
  '--color-success',
  '--color-ideas',
  '--color-habits',
  '--color-tasks',
  '--color-goals',
  '--color-quotes',
  '--color-schedule',
  '--color-calendar',
]

/** Space kept between the popover and its anchor, and between it and the screen's edge. */
const GAP = 6
const EDGE = 8

/** The wallpaper band (WallpaperFrame): the part of the screen nothing covers, inset from the window. */
function frameInsets() {
  const style = getComputedStyle(document.documentElement)
  const read = (name: string) => parseFloat(style.getPropertyValue(name)) || 0
  return {
    top: read('--frame-top'),
    right: read('--frame-right'),
    bottom: read('--frame-bottom'),
    left: read('--frame-left'),
  }
}

export interface PopoverProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  open: boolean
  /** The control it opens from. It sits under it, or above when there's more room there. */
  anchorRef: RefObject<HTMLElement | null>
  /** A press outside the popover and its anchor. */
  onDismiss: () => void
  /** Line up with the anchor's left edge (start, default) or its right (end). */
  align?: 'start' | 'end'
  /** At least as wide as the anchor (a list under its field). */
  matchWidth?: boolean
  /** 'panel' (default): the panel's radius, for a calendar; 'list': a control's, for a list of choices. */
  shape?: 'panel' | 'list'
  ref?: Ref<HTMLDivElement>
  children: ReactNode
}

/**
 * A panel that opens from a control — a calendar under a date field, a
 * list under a time field. Drawn in the page, never a native popup: those
 * are separate windows, and over the desktop wallpaper a click in one
 * only closed it. It is portalled to document.body with fixed placement,
 * above room overlays and dialogs (z-60, toasts stay above it), flips
 * above its anchor when there's no room below, keeps inside the wallpaper
 * band, follows its anchor as the page scrolls, and closes on a press
 * outside. Short of room on both sides, it scrolls. Focus and keys are
 * the caller's (DateField, TimeField).
 */
export function Popover({
  open,
  anchorRef,
  onDismiss,
  align = 'start',
  matchWidth = false,
  shape = 'panel',
  className,
  ref,
  children,
  ...rest
}: PopoverProps) {
  if (!open || typeof document === 'undefined') return null
  return (
    <PopoverPanel
      anchorRef={anchorRef}
      onDismiss={onDismiss}
      align={align}
      matchWidth={matchWidth}
      shape={shape}
      className={className}
      panelRef={ref}
      {...rest}
    >
      {children}
    </PopoverPanel>
  )
}

function PopoverPanel({
  anchorRef,
  onDismiss,
  align,
  matchWidth,
  shape,
  className,
  panelRef,
  children,
  ...rest
}: Omit<PopoverProps, 'open' | 'ref'> & { panelRef?: Ref<HTMLDivElement> }) {
  const ownRef = useRef<HTMLDivElement>(null)
  const setRefs = useMemo(() => mergeRefs(ownRef, panelRef), [panelRef])
  const dismiss = useRef(onDismiss)
  useLayoutEffect(() => {
    dismiss.current = onDismiss
  })

  // Placed by hand on the element, not through state: it moves with every
  // scroll, and a render per scroll event would be wasted work.
  useLayoutEffect(() => {
    const panel = ownRef.current
    const anchor = anchorRef.current
    if (!panel || !anchor) return
    const carried = getComputedStyle(anchor)
    panel.style.colorScheme = carried.colorScheme
    for (const token of CARRIED_TOKENS) {
      const value = carried.getPropertyValue(token)
      if (value) panel.style.setProperty(token, value)
    }

    let frame = 0
    const place = () => {
      frame = 0
      const rect = anchor.getBoundingClientRect()
      const inset = frameInsets()
      const top = inset.top + EDGE
      const bottom = window.innerHeight - inset.bottom - EDGE
      const left = inset.left + EDGE
      const right = window.innerWidth - inset.right - EDGE
      if (matchWidth) panel.style.minWidth = `${Math.min(rect.width, right - left)}px`
      // Its height with all the room it wants (its own max-h still holds),
      // then the side with room for it; short of room either way, it scrolls.
      panel.style.maxHeight = ''
      const wanted = panel.offsetHeight
      const below = bottom - rect.bottom - GAP
      const above = rect.top - GAP - top
      const side = wanted <= below || below >= above ? 'below' : 'above'
      const room = Math.max(side === 'below' ? below : above, Math.min(wanted, 160))
      const height = Math.min(wanted, room)
      panel.style.maxHeight = `${height}px`
      const width = panel.offsetWidth
      const y = side === 'below' ? rect.bottom + GAP : rect.top - GAP - height
      const x = align === 'end' ? rect.right - width : rect.left
      panel.style.top = `${Math.max(top, Math.min(y, bottom - height))}px`
      panel.style.left = `${Math.max(left, Math.min(x, right - width))}px`
      panel.dataset.side = side
      panel.style.visibility = 'visible'
    }
    const schedule = (event?: Event) => {
      // Its own list scrolling moves nothing.
      if (event?.target instanceof Node && panel.contains(event.target)) return
      if (!frame) frame = requestAnimationFrame(place)
    }
    place()
    // Its content changing size (held in by the max-height) and the anchor moving both place it again.
    const resizes = new ResizeObserver(() => schedule())
    resizes.observe(anchor)
    for (const child of panel.children) resizes.observe(child)
    window.addEventListener('scroll', schedule, { capture: true, passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    return () => {
      if (frame) cancelAnimationFrame(frame)
      resizes.disconnect()
      window.removeEventListener('scroll', schedule, { capture: true })
      window.removeEventListener('resize', schedule)
    }
  }, [anchorRef, align, matchWidth])

  // A press outside both closes it. Captured, so a control that stops its
  // own presses (a drag handle) can't keep it open.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target || ownRef.current?.contains(target) || anchorRef.current?.contains(target)) return
      dismiss.current()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [anchorRef])

  return createPortal(
    <div
      ref={setRefs}
      data-popover=""
      className={cn(
        'popover-in fixed top-0 left-0 z-[60] flex flex-col overflow-y-auto overscroll-contain',
        shape === 'list' ? 'rounded-control' : 'rounded-panel',
        'border border-line bg-surface text-ink shadow-lift dark:border-line-strong',
        className,
      )}
      style={{ visibility: 'hidden' }}
      {...rest}
    >
      {children}
    </div>,
    document.body,
  )
}
