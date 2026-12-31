import { Ellipsis, Eye, EyeOff, LayoutGrid, LayoutList, Pencil, Plus, Settings, type LucideIcon } from 'lucide-react'
import { useModules } from '@/core/registry/useModules'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/design/cn'
import { Popover } from '@/design/components/Popover'
import { comboAria } from '@/design/keyboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'

type TipSide = 'top' | 'left' | 'right'

export interface RoomControlsProps {
  /** 'room': dark chips over the artwork. 'glass': clear mode's material. */
  tone: 'room' | 'glass'
  /** 'float': the quiet cluster at the top right. 'inline': the end of the clear-mode dock. */
  placement?: 'float' | 'inline'
  /** Inline only: stacked in a vertical dock. */
  vertical?: boolean
  /** Inline only: which way the tooltips point (inward, away from the screen edge). */
  tipSide?: TipSide
  /** The hotspot-outline toggle — the illustrated room only; clear mode has no invisible regions. */
  hints?: { shown: boolean; onToggle: () => void }
  onEdit: () => void
  /** Behind an open overlay the controls are scenery. */
  inert?: boolean
  /** Custom models can place the floating actions in one menu. */
  compact?: boolean
}

interface RoomAction {
  label: string
  tip: string
  icon: LucideIcon
  run: () => void
  shortcut?: string
  pressed?: boolean
  alignTip?: boolean
}

function RoomActionMenu({ actions, button, inert }: { actions: RoomAction[]; button: string; inert?: boolean }) {
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const first = useRef(0)
  const menuId = useId()
  const [open, setOpen] = useState(false)
  if (inert && open) setOpen(false)

  useLayoutEffect(() => {
    if (!open || inert) return
    const items = panel.current?.querySelectorAll('button')
    if (items) items[first.current < 0 ? items.length - 1 : 0]?.focus()
  }, [open, inert])

  function close(restoreFocus = false) {
    setOpen(false)
    if (restoreFocus) trigger.current?.focus()
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="Room menu"
        aria-haspopup="menu"
        aria-expanded={open && !inert}
        aria-controls={open && !inert ? menuId : undefined}
        data-tip="Room menu"
        data-tip-align="end"
        className={button}
        onClick={() => { first.current = 0; setOpen(!open) }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
          event.preventDefault()
          first.current = event.key === 'ArrowUp' ? -1 : 0
          setOpen(true)
        }}
      >
        <Ellipsis aria-hidden="true" className="size-5" />
      </button>
      <Popover
        ref={panel}
        id={menuId}
        role="menu"
        aria-label="Room menu"
        open={open && !inert}
        anchorRef={trigger}
        align="end"
        shape="list"
        onDismiss={() => close()}
        className="room-smoke min-w-44 border-white/20 bg-black/85 p-1 text-room-ink backdrop-blur-sm"
        onKeyDown={(event) => {
          if (event.key === 'Tab') {
            close(true)
            return
          }
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            close(true)
            return
          }
          const direction = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
          if (!direction && event.key !== 'Home' && event.key !== 'End') return
          const items = [...event.currentTarget.querySelectorAll('button')]
          const here = items.findIndex((item) => item === document.activeElement)
          const next = direction ? (here + direction + items.length) % items.length : event.key === 'End' ? items.length - 1 : 0
          event.preventDefault()
          items[next]?.focus()
        }}
      >
        {actions.map(({ label, tip, icon: Icon, run, shortcut, pressed }) => (
          <button
            key={label}
            type="button"
            role={pressed === undefined ? 'menuitem' : 'menuitemcheckbox'}
            tabIndex={-1}
            aria-checked={pressed}
            aria-keyshortcuts={shortcut}
            className="flex items-center gap-2.5 rounded-control px-3 py-2 text-left text-sm hover:bg-white/10 focus-visible:bg-white/15 focus-visible:outline-none"
            onClick={() => { close(true); run() }}
          >
            <Icon aria-hidden="true" className="size-4" />
            {tip}
          </button>
        ))}
      </Popover>
    </>
  )
}

/**
 * The room's global controls — quick add, edit room, settings, simple
 * mode — outside the fiction of the room: quiet until hovered, but always
 * findable (the only pointer route to settings, the editor and simple
 * mode). Their tips say only what they do: the keys are listed in Settings
 * → Keyboard shortcuts (and the `?` sheet), and assistive tech still hears
 * them through `aria-keyshortcuts`.
 */
export function RoomControls({
  tone,
  placement = 'float',
  vertical = false,
  tipSide,
  hints,
  onEdit,
  inert,
  compact,
}: RoomControlsProps) {
  const navigate = useNavigate()
  const showQuickAdd = useQuickAdd((state) => state.show)
  const float = placement === 'float'
  const hasExtensions = useModules().some((module) => module.category === 'extension')
  const button = cn(
    'flex size-9 items-center justify-center rounded-control transition-colors duration-150 pointer-coarse:size-11',
    // Warm cream icons on a smoked chip, a little blur so busy artwork doesn't show through them.
    tone === 'room' && 'border border-white/20 bg-black/50 text-room-ink backdrop-blur-sm hover:bg-black/65',
    tone === 'glass' && float && 'glass hover:bg-glass-hover',
    tone === 'glass' && !float && 'hover:bg-glass-wash',
  )
  // The cluster's last buttons sit at the right edge: their tips grow leftward.
  const endAlign = float ? 'end' : undefined
  const side = float ? undefined : tipSide
  const actions: RoomAction[] = [
    { label: 'Quick add', tip: 'Quick add', icon: Plus, shortcut: comboAria('n'), run: showQuickAdd },
    ...(tone === 'room' && hasExtensions ? [{
      label: 'All modules and extensions',
      tip: 'All modules and extensions',
      icon: LayoutGrid,
      shortcut: comboAria('0'),
      run: () => navigate('/room/dashboard'),
    }] : []),
    { label: 'Edit room', tip: 'Edit room', icon: Pencil, run: onEdit },
    ...(hints ? [{
      label: 'Hotspot outlines',
      tip: hints.shown ? 'Hide hotspot outlines' : 'Show hotspot outlines',
      icon: hints.shown ? Eye : EyeOff,
      pressed: hints.shown,
      run: hints.onToggle,
    }] : []),
    { label: 'Open settings', tip: 'Settings', icon: Settings, alignTip: true, shortcut: comboAria(','), run: () => navigate('/room/settings') },
    { label: 'Open simple mode', tip: 'Simple mode', icon: LayoutList, alignTip: true, shortcut: comboAria('m'), run: () => navigate('/simple') },
  ]

  return (
    <div
      inert={inert}
      className={cn(
        'flex gap-1.5',
        // Smoke chips over the artwork; their tips are smoke too.
        tone === 'room' && 'room-smoke',
        float && inert && 'invisible',
        float && 'absolute top-3 right-3 z-10 opacity-75 transition-opacity duration-300 focus-within:opacity-100 hover:opacity-100',
        !float && vertical && 'flex-col',
      )}
    >
      {compact && float ? <RoomActionMenu actions={actions} button={button} inert={inert} /> : actions.map(({ label, tip, icon: Icon, run, shortcut, pressed, alignTip }) => (
        <button
          key={label}
          type="button"
          data-tip={label === 'Edit room' ? `Edit room — ${tone === 'room' ? 'wallpaper and hotspots' : 'layout and tiles'}` : tip}
          data-tip-align={alignTip ? endAlign : undefined}
          data-tip-side={side}
          aria-label={label}
          aria-pressed={pressed}
          aria-keyshortcuts={shortcut}
          onClick={run}
          className={button}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  )
}
