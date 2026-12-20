import { ArrowLeft, ArrowUpRight, Plus } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { registry } from '@/core/registry/registry'
import { useEscapeLayer } from '@/design/keyboard'
import { useQuickAdd } from '@/features/quickadd/quickAddStore'
import { useRoomScene } from './roomScene'
import type { RoomTarget } from './targets'

/** Only the controls live here. The reading surface stays on its object in RoomFaces. */
export function RoomPreview({ target, hasWriting, onClose, onOpen, onSelect }: {
  hasWriting: boolean
  target: RoomTarget
  onClose: () => void
  onOpen: () => void
  onSelect: (id: string) => void
}) {
  const openButton = useRef<HTMLButtonElement>(null)
  const quickAdd = registry.get(target.id)?.capabilities?.quickAdd
  const showQuickAdd = useQuickAdd((state) => state.show)
  useEscapeLayer(true, onClose, { level: 'shell' })
  useEffect(() => {
    openButton.current?.focus({ preventScroll: true })
  }, [target.id])

  return (
    <>
      <div
        aria-hidden
        className="room-face-backdrop absolute inset-0 z-[6]"
        onClick={(event) => {
          const hit = useRoomScene.getState().faceAt?.(event.clientX, event.clientY)
          if (!hit) onClose()
          else if (hit !== target.id) onSelect(hit)
        }}
      />
      <div
        data-room-preview=""
        role="group"
        aria-label={target.name + ' preview'}
        className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/20 bg-[#211b18]/90 p-1 text-sm font-medium whitespace-nowrap text-room-ink shadow-lg backdrop-blur-md"
      >
        <button type="button" onClick={onClose} className="flex h-10 items-center gap-2 rounded-full px-4 hover:bg-white/10">
          <ArrowLeft className="size-4" /> Back to room
        </button>
        {quickAdd && (
          <button type="button" onClick={showQuickAdd} className="flex h-10 items-center gap-1.5 rounded-full px-3 hover:bg-white/10">
            <Plus className="size-4" /> Quick add
          </button>
        )}
        <button
          ref={openButton}
          type="button"
          onClick={onOpen}
          aria-describedby={hasWriting ? 'room-reading' : undefined}
          className="flex h-10 items-center gap-2 rounded-full bg-[#f8e9ce] px-4 font-semibold text-[#382719] hover:bg-white"
        >
          Open {target.name} <ArrowUpRight className="size-4" />
        </button>
      </div>
    </>
  )
}
