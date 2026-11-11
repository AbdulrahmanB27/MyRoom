import { useLocation, useNavigate } from 'react-router-dom'
import { useHostProperties } from '@/core/desktop/hostProperties'
import { overlayOriginFrom } from '../RoomOverlay'
import { RoomControls } from '../RoomControls'
import { DASHBOARD_TARGET, type RoomConfig } from '../roomConfig'
import { screenCards, tilePositions, tileTargets, type ClearSettings } from './clearLayout'
import { ClearCards } from './ClearCards'
import { ClearDock } from './ClearDock'
import { ClearTiles } from './ClearTiles'
import { useGlassScheme } from './useGlassScheme'
import type { StageBox } from '../useRoomStage'
import type { ModuleManifest } from '@/core/types'

export interface ClearRoomProps {
  settings: ClearSettings
  /** The room config the tiles derive their places from (its hotspots) or keep (dragged ones). */
  config: RoomConfig
  /** The illustrated room's stage at this screen size — where its hotspots are now. */
  stage: StageBox | null
  /** The shown modules, in digit order. */
  modules: ModuleManifest[]
  glows: Record<string, string>
  showClock: boolean
  onEdit: () => void
  /** Behind an open overlay the clear room is scenery: no Tab stops, no clicks. */
  inert: boolean
}

/**
 * Clear mode's modules in the chosen layout — glass tiles, the dock or
 * widget cards — and the room's controls. Every element opens the same
 * overlay the illustrated room's hotspot would, growing out of it.
 */
export function ClearRoom({ settings, config, stage, modules, glows, showClock, onEdit, inert }: ClearRoomProps) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // The desktop app's wallpaper says which monitor it is on: that screen may have cards of its own.
  const monitor = useHostProperties((state) => state.monitorKey)
  useGlassScheme(settings.glass)
  const section = pathname.split('/')[2] ?? ''
  const active = section === 'dashboard' ? DASHBOARD_TARGET : modules.find((module) => module.basePath === section)?.id

  function open(target: string, element: HTMLElement) {
    const module = modules.find((candidate) => candidate.id === target)
    navigate(module ? `/room/${module.basePath}` : '/room/dashboard', { state: { origin: overlayOriginFrom(element) } })
  }

  return (
    <div className="absolute inset-0" inert={inert} data-desktop="">
      {settings.layout === 'dock' ? (
        <ClearDock
          edge={settings.dockEdge}
          autoHide={settings.dockAutoHide}
          modules={modules}
          glows={glows}
          showClock={showClock}
          active={active}
          onOpen={open}
          onEdit={onEdit}
        />
      ) : settings.layout === 'cards' ? (
        <ClearCards
          layout={screenCards(settings, monitor)}
          modules={modules}
          glows={glows}
          showClock={showClock}
          onOpen={open}
        />
      ) : (
        <ClearTiles
          modules={modules}
          positions={tilePositions(tileTargets(modules.map((module) => module.id)), config, stage)}
          glows={glows}
          showClock={showClock}
          onOpen={open}
        />
      )}
      {settings.layout !== 'dock' && <RoomControls tone="glass" onEdit={onEdit} />}
    </div>
  )
}
