import { expect, it } from 'vitest'
import { catPose, PET_SECONDS } from './cat'

it('returns both cat reactions to the same resting pose', () => {
  for (const curious of [true, false]) {
    expect(Math.abs(catPose(0, PET_SECONDS, curious).turn)).toBe(0)
    expect(catPose(0, 0.6, curious).lift).toBeLessThan(-0.3)
    expect(catPose(0, 0.6, curious).tilt !== 0).toBe(curious)
    expect(catPose(0.75, PET_SECONDS, curious).swish).not.toBe(0)
    expect(catPose(3, PET_SECONDS, curious).swish).toBeCloseTo(0)
  }
})
