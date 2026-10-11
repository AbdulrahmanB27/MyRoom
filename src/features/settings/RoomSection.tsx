import { Image as ImageIcon } from 'lucide-react'
import { useEffect } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { useWeOverrides } from '@/core/we/weOverrides'
import { Panel } from '@/design/components'
import { cardsPatch, readClearSettings, screenCards, withCardsSide } from '@/features/room/clear/clearLayout'
import { useClearBackdrop, type ClearBackdropState } from '@/features/room/clear/useClearBackdrop'
import { loadRoomConfig, updateRoomConfig, useRoomConfig } from '@/features/room/roomConfigStore'
import { RoomStyleFields } from '@/features/room/RoomStyleFields'

function statusText(backdrop: ClearBackdropState): string {
  if (backdrop.kind === 'see-through') return 'Your Windows wallpaper shows through.'
  if (backdrop.kind === 'picture') return "Showing this PC's desktop picture — it changes when Windows changes it."
  if (backdrop.reason === 'remote') {
    return 'Your desktop picture stays on the PC it belongs to, so this device uses a quiet backdrop.'
  }
  if (backdrop.reason === 'outdated') {
    return "MyRoom for Windows on this PC is older than clear mode and can't lend your desktop picture — update it. Until then, a quiet backdrop."
  }
  if (backdrop.reason === 'unreachable') {
    return "MyRoom for Windows on this PC isn't answering, so it uses a quiet backdrop for now — the picture comes back when it does."
  }
  if (backdrop.reason === 'unavailable') {
    return "Windows isn't showing a picture MyRoom can borrow right now (a solid colour, say), so it uses a quiet backdrop."
  }
  return "This copy can't see your desktop picture, so it uses a quiet backdrop. Run MyRoom for Windows on this PC to borrow it."
}

/** What clear mode shows behind the modules here, and why. Mounted only while clear is chosen. */
function BackdropStatus() {
  const backdrop = useClearBackdrop()
  return (
    <p className="flex items-start gap-1.5 pt-1 text-xs text-ink-soft">
      <ImageIcon className="mt-px size-3.5 shrink-0" />
      {statusText(backdrop)}
    </p>
  )
}

/**
 * The room's look: the illustrated room, or clear — the desktop's own
 * wallpaper behind the modules — and clear mode's layout. Part of the
 * room's config (shared by every surface on this PC); applied through
 * the room config store, so the room behind this overlay follows live.
 */
export function RoomSection() {
  const storage = useStorage()
  const config = useRoomConfig((state) => state.config)
  const weBackground = useWeOverrides((state) => state.background)
  const monitorKey = useWeOverrides((state) => state.monitorKey)

  // In simple mode no room keeps the store fresh: read it here, and again
  // when another window saves it.
  const settingsRevision = useRemoteChanges((state) => state.settings)
  useEffect(() => {
    void loadRoomConfig(storage)
  }, [storage, settingsRevision])

  const settings = readClearSettings(config)
  return (
    <Panel className="space-y-1">
      <h3 className="mb-1 text-sm font-semibold">Room</h3>
      <RoomStyleFields
        tone="light"
        // On a desktop-app wallpaper whose screens each have their own cards, the side is this screen's.
        value={{ ...settings, cards: screenCards(settings, monitorKey) }}
        disabled={config === null}
        onChange={(patch) => void updateRoomConfig(storage, patch)}
        onCardsSide={(side) =>
          void updateRoomConfig(storage, cardsPatch(config, monitorKey, (cards) => withCardsSide(cards, side)))
        }
      />
      {settings.background === 'clear' && <BackdropStatus />}
      {weBackground && (
        <p className="pt-1 text-xs text-ink-soft">
          Wallpaper Engine shows the {weBackground === 'clear' ? 'clear' : 'illustrated'} room here (its Room style
          property); this setting is for everywhere else.
        </p>
      )}
    </Panel>
  )
}
