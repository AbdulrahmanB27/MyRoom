import { Select, SettingRow } from '@/design/components'
import type { ClearSettings } from './clear/clearLayout'
import type { CardsSide, ClearGlass, ClearLayout, RoomConfig } from './roomConfig'

const LAYOUT_DESCRIPTIONS: Record<ClearLayout, string> = {
  tiles: 'A small glass tile per module. Move them in the room editor (pencil).',
  dock: 'One tidy bar of modules and the clock along an edge.',
  cards: "Live cards with each module's summary, like desktop widgets.",
}

const SIDE_DESCRIPTIONS: Record<CardsSide, string> = {
  left: 'Stacked down the left, more wrapping inward. Drag them into your order in the room editor (pencil).',
  right: 'Stacked down the right, more wrapping inward. Drag them into your order in the room editor (pencil).',
  free: 'Each card wherever you drag it in the room editor (pencil) — until then, where it was stacked.',
}

const GLASS_DESCRIPTIONS: Record<ClearGlass, string> = {
  theme: 'Light or dark, with the appearance (Settings → App).',
  neutral: "Clear and colourless, the same by day and night — your picture's own colours come through.",
}

type StyleValue = Pick<ClearSettings, 'background' | 'layout' | 'dockEdge' | 'dockAutoHide' | 'glass' | 'cards'>

export interface RoomStyleFieldsProps {
  value: StyleValue
  /** Only the fields that changed; flat, so a partial write is safe. */
  onChange: (patch: Partial<RoomConfig>) => void
  /** The cards' side: for the cards in `value`, which may be one screen's own (see cardsPatch). */
  onCardsSide: (side: CardsSide) => void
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
export function RoomStyleFields({
  value,
  onChange,
  onCardsSide,
  tone,
  disabled,
  backgroundNote,
}: RoomStyleFieldsProps) {
  const clear = value.background === 'clear'
  const background = backgroundNote ? (
    <span className="text-xs text-room-ink-soft">{backgroundNote}</span>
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
        <option value="left">Dock: left edge</option>
        <option value="right">Dock: right edge</option>
        <option value="top">Dock: top edge</option>
        <option value="bottom">Dock: bottom edge</option>
      </Select>
    ) : value.layout === 'cards' ? (
      <Select
        value={value.cards.side}
        onChange={(event) => onCardsSide(event.target.value as CardsSide)}
        aria-label="Card placement"
        tone={tone}
        disabled={disabled}
      >
        <option value="left">Cards on the left</option>
        <option value="right">Cards on the right</option>
        <option value="free">Cards anywhere</option>
      </Select>
    ) : null
  const dockHiding =
    value.layout === 'dock' ? (
      <Select
        value={value.dockAutoHide ? 'hide' : 'show'}
        onChange={(event) => onChange({ clearDockAutoHide: event.target.value === 'hide' })}
        aria-label="Dock hiding"
        tone={tone}
        disabled={disabled}
      >
        <option value="show">Dock always shown</option>
        <option value="hide">Dock auto-hides</option>
      </Select>
    ) : null
  const glass = (
    <Select
      value={value.glass}
      onChange={(event) => onChange({ clearGlass: event.target.value as ClearGlass })}
      aria-label="Glass"
      tone={tone}
      disabled={disabled}
    >
      <option value="theme">Light or dark glass</option>
      <option value="neutral">Neutral glass</option>
    </Select>
  )

  if (tone === 'dark') {
    return (
      <>
        {background}
        {clear && layout}
        {clear && side}
        {clear && dockHiding}
        {clear && glass}
      </>
    )
  }

  return (
    <>
      <SettingRow
        label="Background"
        description="The illustrated room, or clear — your own desktop wallpaper shows behind the modules."
      >
        {background}
      </SettingRow>
      {clear && (
        <SettingRow label="Layout" description={LAYOUT_DESCRIPTIONS[value.layout]}>
          {layout}
        </SettingRow>
      )}
      {clear && side && (
        <SettingRow
          label={value.layout === 'dock' ? 'Dock side' : 'Card placement'}
          description={value.layout === 'dock' ? 'The edge the dock sits on.' : SIDE_DESCRIPTIONS[value.cards.side]}
        >
          {side}
        </SettingRow>
      )}
      {clear && dockHiding && (
        <SettingRow
          label="Dock hiding"
          description={
            value.dockAutoHide
              ? 'Slides out of sight, like an auto-hiding taskbar: move the pointer to its edge to bring it back.'
              : 'Always on screen.'
          }
        >
          {dockHiding}
        </SettingRow>
      )}
      {clear && (
        <SettingRow label="Glass" description={GLASS_DESCRIPTIONS[value.glass]}>
          {glass}
        </SettingRow>
      )}
    </>
  )
}
