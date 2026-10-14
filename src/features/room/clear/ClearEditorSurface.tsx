import type { Dispatch, SetStateAction } from 'react'
import { resolveWallpaper } from '../presets'
import { RoomControls } from '../RoomControls'
import { useRoomStage } from '../useRoomStage'
import { useShownModules } from '../useShownModules'
import { readClearSettings, tilePositions, tileTargets, type CardLayout } from './clearLayout'
import { ClearBackdrop } from './ClearBackdrop'
import { ClearCards } from './ClearCards'
import { ClearDock } from './ClearDock'
import { ClearTiles } from './ClearTiles'
import type { RoomConfig } from '../roomConfig'
import { useGlassScheme } from './useGlassScheme'

const noop = () => {}

/**
 * The room editor's surface in clear mode: the real backdrop and the
 * chosen layout. Tiles drag (pointer or arrow keys) and land in the
 * draft; so do the cards — into a new order down their side, or anywhere
 * in Free — this screen's own when each screen has its own. The dock is a
 * still preview of where it sits.
 */
export function ClearEditorSurface({
  draft,
  setDraft,
  cards,
  changeCards,
}: {
  draft: RoomConfig
  setDraft: Dispatch<SetStateAction<RoomConfig>>
  /** The cards this screen shows (screenCards), and how a change to them reaches the draft. */
  cards: CardLayout
  changeCards: (change: (cards: CardLayout) => CardLayout) => void
}) {
  const settings = readClearSettings(draft)
  // The glass being chosen shows on the cards being arranged.
  useGlassScheme(settings.glass)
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
      ) : settings.layout === 'cards' ? (
        <>
          <ClearCards
            layout={cards}
            modules={modules}
            glows={{}}
            showClock={showClock}
            edit={{
              onReorder: (order) => changeCards((current) => ({ ...current, order })),
              onPlace: (points) => changeCards((current) => ({ ...current, points: { ...current.points, ...points } })),
            }}
          />
          {/* Where the room's controls will float, so no card is put under them unawares. */}
          <div inert className="pointer-events-none">
            <RoomControls tone="glass" onEdit={noop} />
          </div>
        </>
      ) : (
        <div inert className="pointer-events-none absolute inset-0">
          <ClearDock edge={settings.dockEdge} modules={modules} glows={{}} showClock={showClock} onEdit={noop} />
        </div>
      )}
    </div>
  )
}
