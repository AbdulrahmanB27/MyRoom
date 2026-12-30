import { Component, useLayoutEffect, useRef, type ReactNode } from 'react'
import { WidgetActionsProvider } from '@/core/hooks/widgetActions'
import { WidgetRefreshProvider } from '@/core/hooks/useWidgetValue'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import type { DayPhase } from '@/core/theme/daylight'
import { quadTransform, restQuad, type RoomFace } from './faces'
import { DASHBOARD_TARGET } from './roomConfig'
import { useRoomScene } from './roomScene'
import { useMinuteNow } from './useMinuteNow'
import { useRoomCards, useRoomCounts } from './useRoomCards'
import { useWidgetRefreshKey } from './useWidgetRefreshKey'
import type { StageBox } from './useRoomStage'
import type { ModuleManifest, RoomCardContent } from '@/core/types'

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

/** The longest `roomCard` text the monitor shows as a line. */
const SCREEN_LINE = 48

/** A widget that fails leaves its sheet blank — never a message in the picture — and tries again at the next refresh. */
class Blank extends Component<{ resetKey: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidUpdate(previous: { resetKey: string }) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false })
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** The monitor at rest: the time, the day, and what each module has to say in a line (its `roomCard`). */
function ScreenFace({ lines }: { lines: [ModuleManifest, RoomCardContent][] }) {
  const now = useMinuteNow()
  return (
    <div className="flex h-full flex-col justify-between">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-clock text-[40px] leading-none font-light tracking-tight whitespace-nowrap tabular-nums">
          {timeFormat.format(now)}
        </span>
        <span className="text-xs whitespace-nowrap text-ink-soft">{dateFormat.format(now)}</span>
      </div>
      <ul className="space-y-[3px]">
        {lines.map(([module, card]) => (
          <li key={module.id} className="flex items-center gap-1.5 text-xs">
            <module.icon className="size-3.5 shrink-0" style={{ color: module.accentColor }} />
            <span className="min-w-0 truncate">
              {card.text}
              {card.attribution && <span className="text-ink-soft"> · {card.attribution}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export interface RoomFacesProps {
  /** The preset's faces, by module id (or the dashboard's target). */
  faces: Record<string, RoomFace>
  /** The picture's box: a face lies where its object is drawn. */
  stage: StageBox | null
  /** The modules this room shows; a hidden one's sheet stays blank. */
  modules: ModuleManifest[]
  /** The module (or the dashboard) that is open: its panel is on its face, so its widget steps aside. */
  open?: string
  preview?: string
  /** The hour the room shows: a face that is dark at it is written on in light (RoomFace.dark). */
  phase: DayPhase
}

/** Light ink, or dark: as the face was measured at this hour — unmeasured, a screen glows and paper takes ink. */
function inkOf(face: RoomFace, phase: DayPhase, screen: boolean): 'light' | undefined {
  return (face.dark ? face.dark.includes(phase) : screen) ? 'light' : undefined
}

/**
 * What a 3D room's objects show from across the room: each module's own
 * widget (from its manifest — the hub never reaches into a module),
 * written on its object's face — the calendar's page, the pad on its
 * stand, the monitor's screen — where clear mode would put it on a glass
 * card. They are the page's own elements, laid onto the picture in
 * perspective and blended into it (ink on the lit paper, light on the
 * screen), so they are sharp at any size and always current. Not every
 * object carries one: a clock only tells the time (its module has no face
 * here), and the label on the box of ideas only says how many are in it.
 *
 * Placed here from the preset's own measurements — which is all a room
 * that can't run its scene (the still picture) ever needs — and by the
 * scene itself while it draws (`live`), as the camera moves.
 */
export default function RoomFaces({ faces, stage, modules, open, preview, phase }: RoomFacesProps) {
  const storage = useStorage()
  const refreshKey = useWidgetRefreshKey()
  const cards = useRoomCards(storage)
  const counts = useRoomCounts(storage)
  const live = useRoomScene((state) => state.live)
  const layerRef = useRef<HTMLDivElement>(null)
  const shown = modules.filter((module) => faces[module.id])
  const screen = faces[DASHBOARD_TARGET]
  // A status line each ("5 to do today"); a card that is a text to read (a quote) is its own sheet's.
  const lines = modules.flatMap((module): [ModuleManifest, RoomCardContent][] => {
    const card = cards[module.id]
    return card && card.text.length <= SCREEN_LINE ? [[module, card]] : []
  })

  // The transform is never React's: the scene rewrites it frame by frame.
  const ids = shown.map((module) => module.id).join(' ')
  useLayoutEffect(() => {
    const layer = layerRef.current
    if (!layer || !stage) return
    for (const element of layer.querySelectorAll<HTMLElement>('[data-room-face]')) {
      if (!element.hasAttribute('data-reading')) element.scrollTop = 0
      const face = faces[element.dataset.roomFace ?? '']
      if (face) element.style.transform = quadTransform(face.w, face.h, restQuad(face, stage.width, stage.height)) ?? 'scale(0)'
    }
    // A scene that is drawing knows better where they are now.
    useRoomScene.getState().place?.()
  }, [faces, stage, ids, live, preview])

  // The widget may finish loading after the camera settles. Keep each edge
  // opaque when the reader reaches it, including after a resize or edit.
  useLayoutEffect(() => {
    if (!preview) return
    const sheet = layerRef.current?.querySelector<HTMLElement>('[data-reading]')
    if (!sheet) return
    const refresh = () => {
      const { scrollTop, scrollHeight, clientHeight } = sheet
      sheet.toggleAttribute('data-more-above', scrollTop > 1)
      sheet.toggleAttribute('data-more-below', scrollHeight - clientHeight - scrollTop > 1)
    }
    const sizes = new ResizeObserver(refresh)
    const observe = () => {
      sizes.disconnect()
      sizes.observe(sheet)
      for (const child of sheet.children) sizes.observe(child)
      refresh()
    }
    const contents = new MutationObserver(observe)
    contents.observe(sheet, { childList: true, subtree: true, characterData: true })
    sheet.addEventListener('scroll', refresh, { passive: true })
    observe()
    return () => {
      contents.disconnect()
      sizes.disconnect()
      sheet.removeEventListener('scroll', refresh)
      sheet.removeAttribute('data-more-above')
      sheet.removeAttribute('data-more-below')
    }
  }, [preview, ids, faces])

  // The focused widget remains the same DOM node. Let it scroll if a long list runs past the paper.
  function reading(id: string) {
    return preview === id
      ? { 'data-reading': '', id: 'room-reading', tabIndex: 0 }
      : { 'aria-hidden': true }
  }
  return (
    <div ref={layerRef} data-hour={phase} className="room-faces pointer-events-none absolute inset-0">
      <WidgetRefreshProvider value={refreshKey}>
        {screen && (
          <div
            {...reading(DASHBOARD_TARGET)}
            data-room-face={DASHBOARD_TARGET}
            data-kind="screen"
            data-ink={inkOf(screen, phase, true)}
            data-open={open === DASHBOARD_TARGET ? '' : undefined}
            className="room-face"
            style={{ width: screen.w, height: screen.h }}
          >
            <ScreenFace lines={lines.slice(0, 5)} />
          </div>
        )}
        {shown.map((module) => {
          const face = faces[module.id]
          if (face.count) {
            const held = counts[module.id]
            return (
              <div
                key={module.id}
                {...reading(module.id)}
                data-room-face={module.id}
                data-kind="count"
                data-open={open === module.id ? '' : undefined}
                className="room-face"
                style={{ width: face.w, height: face.h }}
              >
                {held && <span className="font-display room-face-count">{held.count}</span>}
                <span className="room-face-counted">{held?.label ?? module.name}</span>
              </div>
            )
          }
          return (
            <div
              key={module.id}
              {...reading(module.id)}
              data-room-face={module.id}
              data-ink={inkOf(face, phase, false)}
              data-open={open === module.id ? '' : undefined}
              className="room-face"
              style={{ width: face.w, height: face.h }}
            >
              <span className="room-face-title" style={{ color: module.accentColor }}>
                <module.icon className="size-3.5 shrink-0" />
                {module.name}
              </span>
              <Blank resetKey={refreshKey}>
                <WidgetActionsProvider value={preview === module.id}>
                  <module.widget.Component />
                </WidgetActionsProvider>
              </Blank>
            </div>
          )
        })}
      </WidgetRefreshProvider>
    </div>
  )
}
