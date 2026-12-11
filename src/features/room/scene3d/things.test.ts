import { readFileSync } from 'node:fs'
import { Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { createThings, type ThingRule } from './things'

function node(name: string, x = 0, y = 1, z = 0): Object3D {
  const made = new Object3D()
  made.name = name
  made.position.set(x, y, z)
  return made
}

/** Run the clock until nothing moves; how many seconds it took. */
function runOut(things: ReturnType<typeof createThings>, limit = 60): number {
  let seconds = 0
  while (things.step(1 / 60)) {
    seconds += 1 / 60
    if (seconds > limit) throw new Error('never came to rest')
  }
  return seconds
}

const place = ({ position, rotation }: Object3D) => [position.x, position.y, position.z, rotation.x, rotation.y, rotation.z].map((n) => Math.round(n * 1e3) / 1e3 + 0)

describe('things in a 3D room', () => {
  it('knows a thing by its name, and its pieces as the one thing', () => {
    const things = createThings([node('do_pens'), node('do_pens_1')], { pens: { does: 'swirl' } }, () => {})
    expect(things.idOf('do_pens')).toBe('do_pens')
    expect(things.idOf('do_pens_1')).toBe('do_pens')
    expect(things.idOf('do_unknown')).toBeUndefined()
    expect(things.idOf('hs_tasks')).toBeUndefined()
    expect(things.touch('do_unknown')).toBe(false)
  })

  it('stirs the pens and leaves the cup where it is', () => {
    const [cup, pen, other] = [node('do_pens'), node('do_pens_1', 0.1), node('do_pens_2', 0.2)]
    const things = createThings([cup, pen, other], { pens: { does: 'swirl' } }, () => {})
    things.touch('do_pens')
    things.step(0.2)
    expect(pen.rotation.y).not.toBe(0)
    expect(other.rotation.y).not.toBe(0)
    expect(cup.rotation.y).toBe(0)
  })

  it.each<ThingRule>([
    { does: 'swirl' },
    { does: 'spin' },
    { does: 'wobble' },
    { does: 'wobble', slow: true },
    { does: 'wobble', steam: true },
    { does: 'swing' },
    { does: 'flutter' },
    { does: 'hop' },
    { does: 'slide', by: [-0.035, 0, -0.03] },
    { does: 'rustle' },
  ])('comes back to exactly where it stood, however often it is touched: %o', (rule) => {
    const nodes = [node('do_it_1', 0.3, 1.2, -0.4), node('do_it_2', 0.5, 1.2, -0.4)]
    const before = nodes.map(place)
    const things = createThings(nodes, { it: rule }, () => {})
    for (let i = 0; i < 4; i++) {
      things.touch('do_it')
      things.step(0.13)
    }
    expect(runOut(things)).toBeLessThan(15)
    expect(nodes.map(place)).toEqual(before)
  })

  it('switches its lamp and moves nothing', () => {
    const switched: string[] = []
    const things = createThings([node('do_lamp')], { lamp: { does: 'switch', lamp: 'lamp' } }, (lamp) => switched.push(lamp))
    expect(things.touch('do_lamp')).toBe(true)
    expect(switched).toEqual(['lamp'])
    expect(things.step(0.1)).toBe(false)
  })

  it('is put back at once in a room that holds still', () => {
    const pen = node('do_pens_1')
    const things = createThings([pen], { pens: { does: 'swirl' } }, () => {})
    things.touch('do_pens')
    things.step(0.3)
    things.settle()
    expect(place(pen)).toEqual(place(node('do_pens_1')))
    expect(things.step(0.1)).toBe(false)
  })
})

describe.each(['study-loft-3d', 'pine-cabin-3d', 'seaside-studio-3d'])('%s', (room) => {
  const { things, lamps } = JSON.parse(readFileSync(`public/wallpapers/${room}/room.json`, 'utf8')) as {
    things: Record<string, ThingRule>
    lamps: Record<string, { light?: object }>
  }

  it('has every lamp on a switch and every switch on a lamp', () => {
    const switches = Object.values(things).filter((rule) => rule.does === 'switch')
    expect(switches.map((rule) => rule.lamp).sort()).toEqual(Object.keys(lamps).sort())
  })

  it('has no more baked lamps than the shader adds', () => {
    expect(Object.values(lamps).filter((lamp) => lamp.light).length).toBeLessThanOrEqual(3)
  })
})
