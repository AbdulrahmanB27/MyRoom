import { LayoutGrid } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type FocusEvent, type SyntheticEvent } from 'react'
import { useHosted } from '@/core/desktop/hostProperties'
import { useScreenEdge } from '@/core/desktop/screenEdge'
import { cn } from '@/design/cn'
import { comboAria } from '@/design/keyboard'
import { ClockFace } from '../RoomClock'
import { RoomControls } from '../RoomControls'
import { DASHBOARD_TARGET, type DockEdge } from '../roomConfig'
import { GLOW_REASON } from '../useRoomGlows'
import { GlowDot } from './GlowDot'
import type { ModuleManifest } from '@/core/types'

const PLACE: Record<DockEdge, string> = {
  left: 'top-1/2 left-3 -translate-y-1/2 flex-col',
  right: 'top-1/2 right-3 -translate-y-1/2 flex-col',
  top: 'top-3 left-1/2 -translate-x-1/2 flex-row',
  bottom: 'bottom-3 left-1/2 -translate-x-1/2 flex-row',
}
/** Auto-hide: slid past its edge, out of sight (the translate composes with PLACE's centring). */
const HIDDEN: Record<DockEdge, string> = {
  left: '-translate-x-[calc(100%+1rem)] opacity-0',
  right: 'translate-x-[calc(100%+1rem)] opacity-0',
  top: '-translate-y-[calc(100%+1rem)] opacity-0',
  bottom: 'translate-y-[calc(100%+1rem)] opacity-0',
}
/**
 * Auto-hide: the strip along the edge that brings the dock back, like the
 * taskbar's. It runs from the screen's own edge, not the room box's: on
 * the desktop app's wallpaper the room box is inset by the band a bar
 * reserves on that edge (WallpaperFrame's `--frame-*`), and a pointer
 * pushed against the screen edge sits in that band — so the strip is
 * fixed to the viewport and spans the band plus its 8px. (Past a bar that
 * is actually drawn there the pointer is over the bar's window and the
 * page hears nothing: the desktop app says so instead, `useScreenEdge`.)
 */
const REVEAL: Record<DockEdge, CSSProperties> = {
  left: { top: 0, bottom: 0, left: 0, width: 'calc(var(--frame-left, 0px) + 0.5rem)' },
  right: { top: 0, bottom: 0, right: 0, width: 'calc(var(--frame-right, 0px) + 0.5rem)' },
  top: { top: 0, left: 0, right: 0, height: 'calc(var(--frame-top, 0px) + 0.5rem)' },
  bottom: { bottom: 0, left: 0, right: 0, height: 'calc(var(--frame-bottom, 0px) + 0.5rem)' },
}
/** Hidden again this long after the pointer leaves (and focus has gone). */
const HIDE_AFTER_MS = 700

/** Tooltips point inward, onto the screen. */
const TIP_SIDE: Record<DockEdge, 'left' | 'right' | 'top' | undefined> = {
  left: 'right',
  right: 'left',
  top: undefined,
  bottom: 'top',
}
/** The open overlay's marker: a bar on the button's inner edge. */
const ACTIVE_BAR: Record<DockEdge, string> = {
  left: 'top-3 right-0 bottom-3 w-[3px]',
  right: 'top-3 bottom-3 left-0 w-[3px]',
  top: 'right-3 bottom-0 left-3 h-[3px]',
  bottom: 'top-0 right-3 left-3 h-[3px]',
}

const itemClass = cn(
  'relative flex flex-col items-center justify-center gap-1 rounded-[0.9rem]',
  'transition-colors duration-150 hover:bg-glass-wash focus-visible:outline-2 focus-visible:outline-offset-1',
)

/**
 * The dock never runs off the room box: short of room along its edge (a
 * laptop screen at 150%, a small window) it folds to its icons — the
 * tooltip and the accessible name still say which is which (dock-short /
 * dock-narrow, src/styles/index.css) — and past that the module buttons
 * give way, down to 36px, so seven modules and the controls still fit a
 * window about 530px tall. Extensions can go past seven: then only the
 * module buttons scroll, between the dashboard and the controls, and
 * their tooltips are drawn outside the bar (`ScrolledTip`), since a
 * scrolling box clips everything that leaves it.
 */
const FIT = {
  vertical: {
    nav: 'max-h-[calc(100%-1.5rem)] dock-short:gap-0.5',
    item: 'h-[60px] dock-short:h-11',
    module: 'w-16 min-h-11 dock-short:min-h-9',
    label: 'dock-short:hidden',
  },
  horizontal: {
    // Its own width: placed from the middle, it would otherwise be held to half the room.
    nav: 'w-max max-w-[calc(100%-1.5rem)] dock-narrow:gap-0.5',
    item: 'h-[60px] dock-narrow:h-11',
    module: 'w-16 min-w-11 dock-narrow:w-11 dock-narrow:min-w-9',
    label: 'dock-narrow:hidden',
  },
}

/** The standard modules all fit; past this many the module buttons may have to scroll. */
const STANDARD_SLOTS = 7

/** A scrolling dock's open tooltip: its text, over the box of the button it belongs to. */
interface ScrolledTip {
  text: string
  box: CSSProperties
}

export interface ClearDockProps {
  edge: DockEdge
  /** The shown modules, in digit order. */
  modules: ModuleManifest[]
  glows: Record<string, string>
  showClock: boolean
  /** The module (or the dashboard) whose overlay is open. */
  active?: string
  onOpen?: (target: string, element: HTMLElement) => void
  /** With it, the room's controls ride at the dock's far end. */
  onEdit?: () => void
  /**
   * Out of sight until the pointer reaches its edge (or focus comes in),
   * like an auto-hiding taskbar — on the desktop wallpaper, where that edge
   * is the screen's. A browser tab, the new tab and the app's window stop
   * short of the screen (a tab strip above, a frame round them): hidden
   * there the dock would leave a bare picture and nothing to push against,
   * so it stays put.
   */
  autoHide?: boolean
}

/**
 * The tidy dock: one glass bar along the chosen edge — the clock (the way
 * to the dashboard), every shown module in digit order, then the room's
 * controls, quieter until the dock is hovered.
 */
export function ClearDock({ edge, modules, glows, showClock, active, onOpen, onEdit, autoHide = false }: ClearDockProps) {
  const [revealed, setRevealed] = useState(false)
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(hideTimer.current), [])
  // Not known yet whether this is a wallpaper: hidden, as a wallpaper's would be, rather than shown and taken back.
  const hosted = useHosted()
  const hiding = autoHide && hosted !== false
  const shown = !hiding || revealed
  function reveal() {
    clearTimeout(hideTimer.current)
    setRevealed(true)
  }
  function hideSoon() {
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => setRevealed(false), HIDE_AFTER_MS)
  }
  // Past another app's bar on this edge (PowerToys' dock, the taskbar) the
  // pointer is over that bar's window and never reaches the strip: the
  // desktop app says it came. Out, then gone again unless it comes onto the dock.
  useScreenEdge(
    edge,
    () => {
      reveal()
      hideSoon()
    },
    hiding,
  )
  // Keyboard users bring it in by tabbing to it, and it stays while focus does.
  function focusLeft(event: FocusEvent<HTMLElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hideSoon()
  }
  const vertical = edge === 'left' || edge === 'right'
  const tipSide = TIP_SIDE[edge]
  const scrolls = modules.length > STANDARD_SLOTS
  const room = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<ScrolledTip | null>(null)
  function showTip(event: SyntheticEvent<HTMLElement>, text: string) {
    const frame = room.current?.getBoundingClientRect()
    if (!scrolls || !frame) return
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    setTip({ text, box: { left: left - frame.left, top: top - frame.top, width, height } })
  }
  const hideTip = () => setTip(null)
  const fit = vertical ? FIT.vertical : FIT.horizontal
  const divider = <span aria-hidden className={cn('shrink-0 bg-glass-line', vertical ? 'my-0.5 h-px w-10' : 'mx-0.5 h-10 w-px')} />

  return (
    <>
      {hiding && (
        // Bare desktop to the desktop app (a click here is the desktop's), but
        // the pointer arriving at the edge still reaches the page and reveals.
        // Outside the size container below: its containment would make it the
        // strip's containing block, and the room box's clip would cut the band off.
        <div aria-hidden data-desktop="" onPointerEnter={reveal} className="fixed" style={REVEAL[edge]} />
      )}
      {/* The room box as a size container, so the dock can tell how much room its edge has. */}
      <div ref={room} className="pointer-events-none absolute inset-0 [container-name:clear-dock] [container-type:size]">
        <nav
          aria-label="Modules"
          onPointerEnter={hiding ? reveal : undefined}
          onPointerLeave={hiding ? hideSoon : undefined}
          onFocus={hiding ? reveal : undefined}
          onBlur={hiding ? focusLeft : undefined}
          className={cn(
            'glass group pointer-events-auto absolute z-10 flex items-center gap-1 rounded-[1.25rem] p-1.5',
            PLACE[edge],
            fit.nav,
            autoHide && 'transition-[translate,opacity] duration-300 ease-out motion-reduce:transition-none',
            !shown && HIDDEN[edge],
          )}
        >
          <button
            type="button"
            aria-label="Open the dashboard"
            aria-keyshortcuts={comboAria('0')}
            aria-current={active === DASHBOARD_TARGET ? 'true' : undefined}
            data-tip="Dashboard"
            data-tip-side={tipSide}
            onClick={(event) => onOpen?.(DASHBOARD_TARGET, event.currentTarget)}
            className={cn(itemClass, 'shrink-0', fit.item, showClock ? (vertical ? 'w-16' : 'w-24') : 'w-16')}
          >
            {showClock ? (
              <ClockFace variant="dock" />
            ) : (
              <>
                <LayoutGrid className="size-5" style={{ color: 'var(--color-ideas)' }} />
                <span className={cn('text-2xs font-medium', fit.label)}>Dashboard</span>
              </>
            )}
            {active === DASHBOARD_TARGET && (
              <span
                aria-hidden
                className={cn('absolute rounded-full', ACTIVE_BAR[edge])}
                style={{ backgroundColor: 'var(--color-room-glow)' }}
              />
            )}
          </button>
          {divider}
          <div
            onScroll={scrolls ? hideTip : undefined}
            className={cn(
              'flex min-h-0 min-w-0 items-center gap-[inherit]',
              vertical && 'flex-col',
              scrolls && (vertical ? 'overflow-x-hidden overflow-y-auto' : 'overflow-x-auto overflow-y-hidden'),
            )}
          >
            {modules.map((module, index) => {
              const digit = index < 9 ? String(index + 1) : ''
              const glow = glows[module.id]
              // A lit module says why, in the tip and its name, beside its badge.
              const today = glow ? ` — ${GLOW_REASON}` : ''
              const name = `${module.name}${today}`
              return (
                <button
                  key={module.id}
                  type="button"
                  aria-label={`Open ${name}`}
                  aria-keyshortcuts={digit ? comboAria(digit) : undefined}
                  aria-current={active === module.id ? 'true' : undefined}
                  data-tip={scrolls ? undefined : name}
                  data-tip-side={tipSide}
                  onPointerEnter={(event) => showTip(event, name)}
                  onPointerLeave={hideTip}
                  onFocus={(event) => event.currentTarget.matches(':focus-visible') && showTip(event, name)}
                  onBlur={hideTip}
                  onClick={(event) => onOpen?.(module.id, event.currentTarget)}
                  className={cn(itemClass, fit.item, fit.module)}
                >
                  <module.icon className="size-5 shrink-0" style={{ color: module.accentColor }} />
                  <span className={cn('max-w-full truncate px-1 text-2xs font-medium', fit.label)}>{module.name}</span>
                  {glow && <GlowDot color={glow} className="top-1.5 right-2" />}
                  {active === module.id && (
                    <span
                      aria-hidden
                      className={cn('absolute rounded-full', ACTIVE_BAR[edge])}
                      style={{ backgroundColor: module.accentColor }}
                    />
                  )}
                </button>
              )
            })}
          </div>
          {onEdit && (
            <>
              {divider}
              <div
                className={cn(
                  'shrink-0 opacity-60 transition-opacity duration-300',
                  'group-focus-within:opacity-100 group-hover:opacity-100',
                )}
              >
                <RoomControls tone="glass" placement="inline" vertical={vertical} tipSide={tipSide} onEdit={onEdit} />
              </div>
            </>
          )}
        </nav>
        {tip && shown && (
          <span
            key={tip.text}
            aria-hidden
            data-tip={tip.text}
            data-tip-side={tipSide}
            data-tip-open="glass"
            className="absolute z-20"
            style={tip.box}
          />
        )}
      </div>
    </>
  )
}
