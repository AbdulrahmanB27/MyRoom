import { Film, ImagePlus, SunMoon, Trash2 } from 'lucide-react'
import { useId } from 'react'
import { Button, Select } from '@/design/components'
import { cn } from '@/design/cn'
import type { DayPhase } from '@/core/theme/daylight'
import { artKind, DAY_PHASES, heldPhase, phaseScrims } from './presets'
import type { RoomConfig } from './roomConfig'

// The editor toolbar's quiet controls (as in RoomEditor): cream ink, a smoke well on hover.
const quiet = 'text-room-ink hover:bg-white/10 hover:text-room-ink'

/**
 * Set time of day: the wallpaper follows the clock (the default — day,
 * dusk and night art in turn), or keeps one hour. A choice of four, not a
 * toggle, so turning the dynamic room off is never what pressing it does.
 * The room editor's toolbar, so its dark tone.
 */
export function TimeOfDaySelect({
  config,
  onChange,
}: {
  config: RoomConfig
  onChange: (patch: Partial<RoomConfig>) => void
}) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className="flex items-center gap-1 text-xs text-room-ink-soft">
        <SunMoon className="size-3.5" /> Set time of day
      </span>
      <Select
        value={config.followDaylight ? 'clock' : heldPhase(config)}
        onChange={(event) =>
          onChange(
            event.target.value === 'clock'
              ? { followDaylight: true }
              : { followDaylight: false, fixedPhase: event.target.value as DayPhase },
          )
        }
        aria-label="Set time of day"
        tone="dark"
      >
        <option value="clock">Follows the clock</option>
        <option value="day">Day</option>
        <option value="dusk">Dusk</option>
        <option value="night">Night</option>
      </Select>
    </span>
  )
}

/** A small picture of one hour's art: its own version, or the main picture tinted for the hour. */
function PhaseThumb({ src, phase, own }: { src: string; phase: DayPhase; own: boolean }) {
  const video = artKind(src) === 'video'
  const scrim = own ? undefined : phaseScrims[phase]
  return (
    <span
      aria-hidden
      className={cn(
        'relative h-7 w-12 shrink-0 overflow-hidden rounded-sm border',
        // An hour without its own version shows the main picture: a dashed edge says so.
        own ? 'border-white/30' : 'border-dashed border-white/40',
      )}
    >
      {video ? (
        <video src={src} muted playsInline preload="metadata" className="h-full w-full object-cover" />
      ) : (
        <img src={src} alt="" draggable={false} className="h-full w-full object-cover" />
      )}
      {scrim && <span className="absolute inset-0" style={{ background: scrim }} />}
      {video && <Film className="absolute right-0.5 bottom-0.5 size-3 text-room-ink drop-shadow" />}
    </span>
  )
}

/**
 * Times of day: the owner's own wallpaper at each hour — a slot for day,
 * dusk and night, each a picture or a video of the same room. An empty
 * slot shows the main picture with the hour's ambient tint; several files
 * chosen at once with Upload fill the slots by their names. A row of the
 * room editor's toolbar, shown while the wallpaper is the owner's own.
 */
export function PhaseArtSlots({
  config,
  onUpload,
  onRemove,
  tipSide,
}: {
  config: RoomConfig
  onUpload: (phase: DayPhase) => void
  onRemove: (phase: DayPhase) => void
  tipSide?: 'top'
}) {
  const labelId = useId()
  const main = config.customWallpaper
  if (!main) return null
  const any = DAY_PHASES.some((phase) => config.customByPhase?.[phase])
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="flex basis-full flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/10 pt-2"
    >
      <span id={labelId} className="text-xs font-semibold text-room-ink">
        Times of day
      </span>
      {DAY_PHASES.map((phase) => {
        const own = config.customByPhase?.[phase]
        return (
          <span key={phase} className="flex items-center gap-1.5">
            <PhaseThumb src={own ?? main} phase={phase} own={!!own} />
            <span className="text-xs text-room-ink capitalize">{phase}</span>
            <Button
              size="sm"
              variant="ghost"
              className={cn(quiet, 'px-2')}
              aria-label={own ? `Replace the ${phase} version` : `Upload a ${phase} version`}
              onClick={() => onUpload(phase)}
            >
              <ImagePlus className="size-3.5" /> {own ? 'Replace' : 'Upload'}
            </Button>
            {own && (
              <button
                type="button"
                aria-label={`Remove the ${phase} version`}
                data-tip={`Remove the ${phase} version`}
                data-tip-side={tipSide}
                onClick={() => onRemove(phase)}
                className="flex size-7 items-center justify-center rounded-md text-room-ink-soft hover:bg-white/10 hover:text-room-ink pointer-coarse:size-10"
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </span>
        )
      })}
      <span className="text-xs text-room-ink-soft">
        {any
          ? 'An empty slot shows the main picture, tinted at dusk and night.'
          : 'Add a version for each time of day — until then the main picture is tinted at dusk and night.'}
      </span>
    </div>
  )
}
