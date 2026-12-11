import type { DayPhase } from '@/core/theme/daylight'

/**
 * Which of a 3D room's lamps are on. Left alone they follow the hour —
 * out by day, lit from dusk — and one that someone turned on or off stays
 * as they left it until the hour changes, when the room goes back to its
 * own ways. Remembered by this device's browser, not in the room's
 * settings: a lamp is no more synced than the one on your desk.
 */

const KEY = 'myroom.lamps'

interface Remembered {
  phase: DayPhase
  set: Record<string, boolean>
}

export interface LampSwitches {
  isOn(lamp: string): boolean
  toggle(lamp: string): void
  /** The hour changed: every lamp as it is at this one. */
  setPhase(phase: DayPhase): void
}

function read(): Record<string, Remembered> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return stored && typeof stored === 'object' ? (stored as Record<string, Remembered>) : {}
  } catch {
    return {}
  }
}

/** `room`: whose lamps. `lit`: whether an hour is one the lamps are lit at. */
export function createLampSwitches(room: string, phase: DayPhase, lit: (phase: DayPhase) => boolean): LampSwitches {
  let now = phase
  const kept = read()[room]
  let set: Record<string, boolean> = kept && kept.phase === phase && kept.set ? { ...kept.set } : {}

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...read(), [room]: { phase: now, set } satisfies Remembered }))
    } catch {
      // Not remembered, then.
    }
  }

  const isOn = (lamp: string) => set[lamp] ?? lit(now)
  return {
    isOn,
    toggle(lamp) {
      set = { ...set, [lamp]: !isOn(lamp) }
      save()
    },
    setPhase(next) {
      if (next === now) return
      now = next
      set = {}
      save()
    },
  }
}
