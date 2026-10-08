import type { Dispatch, SetStateAction } from 'react'
import { resolveWallpaper } from '../presets'
import { RoomControls } from '../RoomControls'
import { useRoomStage } from '../useRoomStage'
import { useShownModules } from '../useShownModules'
import { readClearSettings, tilePositions, tileTargets } from './clearLayout'
import { ClearBackdrop } from './ClearBackdrop'
import { ClearCards } from './ClearCards'
import { ClearDock } from './ClearDock'
import { ClearTiles } from './ClearTiles'
import type { RoomConfig } from '../roomConfig'

const noop = () => {}

/**
 * The room editor's surface in clear mode: the real backdrop and the
 * chosen layout. Tiles drag (pointer or arrow keys) and land in the
 * draft; the dock and the cards are a still preview of where they sit.
 */
export function ClearEditorSurface({
  draft,
  setDraft,
}: {
  draft: RoomConfig
  setDraft: Dispatch<SetStateAction<RoomConfig>>
}) {
  const settings = readClearSettings(draft)
  const modules = useShownModules()
  const showClock = draft.showClock ?? true
  // Undragged tiles sit where the illustrated room's hotspots are at this size.
  const { containerRef, stage } = useRoomStage(resolveWallpaper(draft).aspect)

  return (
    <div ref={containerRef} className="absolute inset-0">
      <ClearBackdrop />
      {settings.layout === 'tiles' ? (
        <ClearTiles
          modules={modules}
          positions={tilePositions(tileTargets(modules.map((module) => module.id)), draft, stage)}
          glows={{}}
          showClock={showClock}
          edit={{
            onMove: (target, point) =>
              setDraft((previous) => ({
                ...previous,
                clearTiles: { ...readClearSettings(previous).tiles, [target]: point },
              })),
          }}
        />
      ) : (
        <div inert className="pointer-events-none absolute inset-0">
          {settings.layout === 'dock' ? (
            <ClearDock edge={settings.dockEdge} modules={modules} glows={{}} showClock={showClock} onEdit={noop} />
          ) : (
            <>
              <ClearCards side={settings.cardsSide} modules={modules} glows={{}} showClock={showClock} />
              <RoomControls tone="glass" onEdit={noop} />
            </>
          )}
        </div>
      )}
    </div>
  )
}
