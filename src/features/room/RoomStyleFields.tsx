import type { ReactNode } from 'react'
import { Select } from '@/design/components'
import type { ClearSettings } from './clear/clearLayout'
import type { ClearLayout, RoomConfig } from './roomConfig'

const LAYOUT_DESCRIPTIONS: Record<ClearLayout, string> = {
  tiles: 'A small glass tile per module. Move them in the room editor (pencil).',
  dock: 'One tidy bar of modules and the clock along an edge.',
  cards: "Live cards with each module's summary, like desktop widgets.",
}

type StyleValue = Pick<ClearSettings, 'background' | 'layout' | 'dockEdge' | 'cardsSide'>

export interface RoomStyleFieldsProps {
  value: StyleValue
  /** Only the fields that changed; flat, so a partial write is safe. */
  onChange: (patch: Partial<RoomConfig>) => void
  /** 'light': Settings rows with explanations. 'dark': compact selects in the room editor's toolbar. */
  tone: 'light' | 'dark'
  disabled?: boolean
  /**
   * The room editor where Wallpaper Engine's Room style decides the look:
   * `value.background` is that, shown as this note instead of a choice.
   */
  backgroundNote?: string
}

/**
 * The room's style — illustrated or clear, and clear mode's layout and
 * side — as one set of choices, shared by Settings → Room and the room
 * editor's toolbar so the two never drift apart.
 */
export function RoomStyleFields({ value, onChange, tone, disabled, backgroundNote }: RoomStyleFieldsProps) {
  const clear = value.background === 'clear'
  const background = backgroundNote ? (
    <span className="text-xs text-room-ink/70">{backgroundNote}</span>
  ) : (
    <Select
      value={value.background}
      onChange={(event) => onChange({ background: event.target.value as RoomConfig['background'] })}
      aria-label="Background"
      tone={tone}
      disabled={disabled}
    >
      <option value="room">Illustrated room</option>
      <option value="clear">Clear</option>
    </Select>
  )
  const layout = (
    <Select
      value={value.layout}
      onChange={(event) => onChange({ clearLayout: event.target.value as ClearLayout })}
      aria-label="Layout"
      tone={tone}
      disabled={disabled}
    >
      <option value="tiles">Glass tiles</option>
      <option value="dock">Dock</option>
      <option value="cards">Widget cards</option>
    </Select>
  )
  const side =
    value.layout === 'dock' ? (
      <Select
        value={value.dockEdge}
        onChange={(event) => onChange({ clearDockEdge: event.target.value as RoomConfig['clearDockEdge'] })}
        aria-label="Dock side"
        tone={tone}
        disabled={disabled}
      >
        <option value="left">Left edge</option>
        <option value="right">Right edge</option>
        <option value="top">Top edge</option>
        <option value="bottom">Bottom edge</option>
      </Select>
    ) : value.layout === 'cards' ? (
      <Select
        value={value.cardsSide}
        onChange={(event) => onChange({ clearCardsSide: event.target.value as RoomConfig['clearCardsSide'] })}
        aria-label="Card side"
        tone={tone}
        disabled={disabled}
      >
        <option value="left">Left side</option>
        <option value="right">Right side</option>
      </Select>
    ) : null

  if (tone === 'dark') {
    return (
      <>
        {background}
        {clear && layout}
        {clear && side}
      </>
    )
  }

  return (
    <>
      <Row title="Background" description="The illustrated room, or clear — your own desktop wallpaper shows behind the modules.">
        {background}
      </Row>
      {clear && (
        <Row title="Layout" description={LAYOUT_DESCRIPTIONS[value.layout]}>
          {layout}
        </Row>
      )}
      {clear && side && (
        <Row
          title={value.layout === 'dock' ? 'Dock side' : 'Card side'}
          description={
            value.layout === 'dock' ? 'The edge the dock sits on.' : 'The side the cards stack on; more wrap inward.'
          }
        >
          {side}
        </Row>
      )}
    </>
  )
}

function Row({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5">
      <div className="max-w-md">
        <span className="block text-sm">{title}</span>
        <span className="block text-xs text-ink-soft">{description}</span>
      </div>
      {children}
    </div>
  )
}
