import { Image as ImageIcon } from 'lucide-react'
import { useEffect } from 'react'
import { useHostProperties } from '@/core/desktop/hostProperties'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useRemoteChanges } from '@/core/storage/changeFeed'
import { cardsPatch, readClearSettings, screenCards, withCardsSide } from '@/features/room/clear/clearLayout'
import { useClearBackdrop, type ClearBackdropState } from '@/features/room/clear/useClearBackdrop'
import { loadRoomConfig, updateRoomConfig, useRoomConfig } from '@/features/room/roomConfigStore'
import { SettingRow, Switch } from '@/design/components'
import { RoomStyleFields } from '@/features/room/RoomStyleFields'
import { LiveWallpaperRow } from './LiveWallpaperRow'
import { SettingsSection } from './SettingsSection'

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
    <p className="flex items-start gap-1.5 py-2.5 text-xs text-ink-soft">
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
export function RoomSection({ id }: { id: string }) {
  const storage = useStorage()
  const config = useRoomConfig((state) => state.config)
  const monitorKey = useHostProperties((state) => state.monitorKey)

  // In simple mode no room keeps the store fresh: read it here, and again
  // when another window saves it.
  const settingsRevision = useRemoteChanges((state) => state.settings)
  useEffect(() => {
    void loadRoomConfig(storage)
  }, [storage, settingsRevision])

  const settings = readClearSettings(config)
  return (
    <SettingsSection id={id} title="Room">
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
      <SettingRow
        as="label"
        label="3D Eco mode"
        description="Limit idle animation to 12 fps and lower resolution in 3D rooms. Camera motion keeps its normal frame rate."
      >
        <Switch
          checked={config?.ecoMode === true}
          disabled={config === null}
          onChange={(ecoMode) => void updateRoomConfig(storage, { ecoMode })}
        />
      </SettingRow>
      <LiveWallpaperRow />
    </SettingsSection>
  )
}
