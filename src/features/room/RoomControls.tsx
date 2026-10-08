import { Eye, EyeOff, LayoutList, Pencil, Plus, Settings } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/design/cn'
import { comboAria, comboText } from '@/design/keyboard'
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
}

/**
 * The room's global controls — quick add, edit room, settings, simple
 * mode — outside the fiction of the room: quiet until hovered.
 */
export function RoomControls({
  tone,
  placement = 'float',
  vertical = false,
  tipSide,
  hints,
  onEdit,
  inert,
}: RoomControlsProps) {
  const navigate = useNavigate()
  const showQuickAdd = useQuickAdd((state) => state.show)
  const float = placement === 'float'
  const button = cn(
    'flex size-9 items-center justify-center rounded-control transition-colors duration-150',
    tone === 'room' && 'border border-white/15 bg-black/35 hover:bg-black/55',
    tone === 'glass' && float && 'glass hover:bg-glass-hover',
    tone === 'glass' && !float && 'hover:bg-glass-hover',
  )
  // The cluster's last buttons sit at the right edge: their tips grow leftward.
  const endAlign = float ? 'end' : undefined
  const side = float ? undefined : tipSide

  return (
    <div
      inert={inert}
      className={cn(
        'flex gap-1.5',
        float && 'absolute top-3 right-3 z-10 opacity-40 transition-opacity duration-300 focus-within:opacity-100 hover:opacity-100',
        !float && vertical && 'flex-col',
      )}
    >
      <button
        type="button"
        data-tip={`Quick add — capture an idea, task, or quote · ${comboText('n')}`}
        data-tip-side={side}
        aria-label="Quick add"
        aria-keyshortcuts={comboAria('n')}
        onClick={showQuickAdd}
        className={button}
      >
        <Plus className="size-4" />
      </button>
      <button
        type="button"
        data-tip={tone === 'room' ? 'Edit room — wallpaper and hotspots' : 'Edit room — layout and tiles'}
        data-tip-side={side}
        aria-label="Edit room"
        onClick={onEdit}
        className={button}
      >
        <Pencil className="size-4" />
      </button>
      {hints && (
        <button
          type="button"
          data-tip={hints.shown ? 'Hide hotspot outlines' : 'Show hotspot outlines'}
          data-tip-side={side}
          aria-label="Toggle hotspot hints"
          onClick={hints.onToggle}
          className={button}
        >
          {hints.shown ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
        </button>
      )}
      <button
        type="button"
        data-tip={`Settings · ${comboText(',')}`}
        data-tip-align={endAlign}
        data-tip-side={side}
        aria-label="Open settings"
        aria-keyshortcuts={comboAria(',')}
        onClick={() => navigate('/room/settings')}
        className={button}
      >
        <Settings className="size-4" />
      </button>
      <button
        type="button"
        data-tip={`Simple mode — the same modules as a fast list · ${comboText('m')}`}
        data-tip-align={endAlign}
        data-tip-side={side}
        aria-label="Open simple mode"
        aria-keyshortcuts={comboAria('m')}
        onClick={() => navigate('/simple')}
        className={button}
      >
        <LayoutList className="size-4" />
      </button>
    </div>
  )
}
