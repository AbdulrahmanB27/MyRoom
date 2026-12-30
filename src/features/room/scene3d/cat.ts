/** Poses use the head and tail pivots exported with all three rooms. */
export const PET_SECONDS = 3.4

export function catPose(time: number, petted: number, curious: boolean) {
  const awake = petted < PET_SECONDS
  const rise = awake ? Math.min(1, petted / 0.35) * Math.min(1, (PET_SECONDS - petted) / 0.9) : 0
  const lift = rise * rise * (3 - 2 * rise)
  const lean = curious ? Math.sin(petted * 2.35) : 0
  // A sleeping cat occasionally flicks its tail without waking the renderer.
  const dream = time % 23
  const flick = dream < 2 ? Math.sin(dream * Math.PI * 2) * Math.sin(dream * Math.PI / 2) ** 2 * 0.11 : 0
  return {
    breath: 1 + Math.sin(time * 1.5) * 0.022 + (awake ? Math.sin(Math.min(1, petted / 0.45) * Math.PI) * 0.05 : 0),
    lift: -lift * (0.42 + Math.sin(petted * 7) * 0.035 + 0.055 * lean),
    turn: lift * (0.38 - 0.1 * lean),
    tilt: 0.14 * lift * lean,
    swish: flick * (1 - lift) + Math.sin(petted * (curious ? 7 : 10)) * 0.3 * lift,
  }
}
