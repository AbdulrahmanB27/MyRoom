import type { Object3D } from 'three'

/**
 * What in a 3D room answers a click besides the modules' objects and the
 * cat: the pens go round their cup, the mug rocks and steams, the leaves
 * rustle, the lamps go on and off. Each is a part of the model named
 * `do_<thing>` — with, where pieces of it move apart, `do_<thing>_<n>` —
 * turning on its own origin, and a rule in room.json for how
 * (scripts/room3d: `thing(...)`).
 *
 * Nothing here draws: a step moves the nodes, and says whether anything
 * is still moving.
 */

type Point = [number, number, number]

export interface ThingRule {
  does: 'swirl' | 'spin' | 'wobble' | 'swing' | 'flutter' | 'hop' | 'slide' | 'rustle' | 'switch'
  /** The lamp it turns on and off. */
  lamp?: string
  /** Where it slides to, and back from (m). */
  by?: Point
  /** It steams the more for being nudged. */
  steam?: boolean
  /** A heavy thing: rocks slowly. */
  slow?: boolean
  /** Also clicked near these points, within `reach` of any (a string of bulbs, too small to hit). */
  near?: Point[]
  reach?: number
}

/** A number on its way to 0: an angle, a height — and its speed. */
interface Spring {
  x: number
  v: number
}

interface Thing {
  rule: ThingRule
  nodes: Object3D[]
  /** Where each node is when nothing has touched it. */
  rest: Point[]
  springs: Spring[]
  /** Seconds since it was touched. */
  age: number
  /** Turning (swirl, spin): from, to, over how long — one each. */
  turns: { from: number; to: number; at: number }[]
  moving: boolean
}

const TURN = Math.PI * 2
/** How long a stir of the pens takes to die down, the first pen's; and a spin of one thing. */
const SWIRL_SECONDS = 2.3
const SPIN_SECONDS = 1.5
const HOP_SPEED = 1.0
const GRAVITY = 6.5

export interface Things {
  /** The thing a node of the model belongs to, as `touch` takes it (`do_pens`) — undefined for anything else. */
  idOf(nodeName: string): string | undefined
  ruleOf(id: string): ThingRule | undefined
  ids: string[]
  /** It was clicked. False for nothing known. */
  touch(id: string): boolean
  /** Move what is moving, `dt` seconds on. True while anything still is. */
  step(dt: number): boolean
  /** How hard a thing's leaves are shaken just now, 0 to 1. */
  rustle(id: string): number
  /** How hard something steams for having been nudged, 0 to 1. */
  steam(): number
  /** Put everything back where it belongs, at once (a room that holds still). */
  settle(): void
}

const easeOut = (t: number) => 1 - (1 - t) ** 3

export function createThings(nodes: Object3D[], rules: Record<string, ThingRule>, onSwitch: (lamp: string) => void): Things {
  const idOf = (name: string) => {
    const found = /^do_([a-z]+)(?:_\d+)?$/.exec(name)?.[1]
    return found && rules[found] ? `do_${found}` : undefined
  }
  const things = new Map<string, Thing>()
  for (const [name, rule] of Object.entries(rules)) {
    const own = nodes.filter((node) => idOf(node.name) === `do_${name}`)
    // Where its pieces move by themselves (the pens), what holds them (the cup) stays put.
    const pieces = own.filter((node) => /_\d+$/.test(node.name))
    const moved = pieces.length > 0 ? pieces : own
    things.set(`do_${name}`, {
      rule,
      nodes: moved,
      rest: moved.map((node) => [node.position.x, node.position.y, node.position.z]),
      springs: moved.map(() => ({ x: 0, v: 0 })),
      turns: moved.map(() => ({ from: 0, to: 0, at: 1e9 })),
      age: 1e9,
      moving: false,
    })
  }
  let steam = 0

  function still(thing: Thing) {
    thing.moving = false
    thing.nodes.forEach((node, i) => {
      node.position.set(...thing.rest[i])
      node.rotation.set(0, 0, 0)
      thing.springs[i] = { x: 0, v: 0 }
      thing.turns[i] = { from: 0, to: 0, at: 1e9 }
    })
  }

  /** A spring back to 0: stiffness and damping per second. True while it still moves. */
  function sprung(spring: Spring, stiff: number, damp: number, dt: number): boolean {
    // In small steps: a frame may be a tenth of a second.
    for (let left = dt; left > 0; left -= 0.01) {
      const step = Math.min(0.01, left)
      spring.v += (-stiff * spring.x - damp * spring.v) * step
      spring.x += spring.v * step
    }
    if (Math.abs(spring.x) > 0.0015 || Math.abs(spring.v) > 0.01) return true
    spring.x = spring.v = 0
    return false
  }

  function move(thing: Thing, dt: number): boolean {
    const { rule, nodes: moved, rest } = thing
    let busy = false
    thing.age += dt
    moved.forEach((node, i) => {
      const spring = thing.springs[i]
      switch (rule.does) {
        case 'swirl':
        case 'spin': {
          const turn = thing.turns[i]
          // Each at its own pace: they fan out, and come to rest one after another.
          const seconds = rule.does === 'swirl' ? SWIRL_SECONDS * (1 + (i % 3) * 0.16) : SPIN_SECONDS
          turn.at += dt
          const t = Math.min(1, turn.at / seconds)
          const angle = turn.from + (turn.to - turn.from) * easeOut(t)
          // Always home to a whole number of turns: where it was lit.
          node.rotation.y = t < 1 ? angle % TURN : 0
          node.position.y = rest[i][1] + (t < 1 ? Math.sin(Math.PI * t) * (rule.does === 'swirl' ? 0.006 : 0.03) : 0)
          if (t < 1) busy = true
          else turn.from = turn.to = 0
          break
        }
        case 'wobble':
          busy = sprung(spring, rule.slow ? 20 : 150, rule.slow ? 1.1 : 5.5, dt) || busy
          node.rotation.z = spring.x * (rule.slow ? 0.6 : 1)
          node.rotation.x = spring.x * (rule.slow ? 1 : 0.35)
          break
        case 'swing':
          busy = sprung(spring, 11, 0.75, dt) || busy
          node.rotation.z = spring.x
          break
        case 'flutter':
          // Out from the wall and back against it, never through it.
          busy = sprung(spring, 110, 3.2, dt) || busy
          node.rotation.x = -Math.abs(spring.x)
          break
        case 'hop':
          if (spring.x > 0 || spring.v !== 0) {
            // One after another.
            if (thing.age < i * 0.09) {
              busy = true
              break
            }
            spring.v -= GRAVITY * dt
            spring.x += spring.v * dt
            if (spring.x <= 0) {
              spring.x = 0
              spring.v = spring.v < -0.35 ? -spring.v * 0.42 : 0
            }
            busy = busy || spring.x > 0 || spring.v !== 0
          }
          node.position.y = rest[i][1] + spring.x
          node.rotation.z = Math.sin(spring.x * 22) * 0.22 * (i % 2 ? -1 : 1)
          break
        case 'slide': {
          const goal = thing.age < 0.9 ? 1 : 0
          spring.x += (goal - spring.x) * (1 - Math.exp(-dt * 9))
          if (goal === 0 && spring.x < 0.004) spring.x = 0
          const by = rule.by ?? [0, 0, 0]
          node.position.set(rest[i][0] + by[0] * spring.x, rest[i][1] + by[1] * spring.x, rest[i][2] + by[2] * spring.x)
          busy = busy || goal === 1 || spring.x > 0
          break
        }
        default:
          break
      }
    })
    if (rule.does === 'rustle' && thing.age < 4) busy = true
    return busy
  }

  return {
    idOf,
    ruleOf: (id) => things.get(id)?.rule,
    ids: [...things.keys()],
    touch(id) {
      const thing = things.get(id)
      if (!thing) return false
      const { rule } = thing
      if (rule.steam) steam = 1
      if (rule.does === 'switch') {
        if (rule.lamp) onSwitch(rule.lamp)
        return true
      }
      thing.age = 0
      thing.moving = true
      thing.nodes.forEach((node, i) => {
        const spring = thing.springs[i]
        const turn = thing.turns[i]
        switch (rule.does) {
          case 'swirl':
            turn.from = node.rotation.y
            turn.to = TURN * (2 + (i % 2))
            turn.at = 0
            break
          case 'spin':
            turn.from = node.rotation.y
            turn.to = TURN
            turn.at = 0
            break
          case 'wobble':
            spring.v += (rule.slow ? 0.75 : 2.2) * (spring.v < 0 ? -1 : 1)
            break
          case 'swing':
            spring.v += 0.42 * (spring.v < 0 ? -1 : 1)
            break
          case 'flutter':
            spring.v += 4.5 * (spring.v < 0 ? -1 : 1)
            break
          case 'hop':
            spring.v = HOP_SPEED * (1 - (i % 3) * 0.14)
            break
          default:
            break
        }
      })
      return true
    },
    step(dt) {
      let busy = false
      for (const thing of things.values()) {
        if (!thing.moving) continue
        thing.moving = move(thing, dt)
        busy = busy || thing.moving
      }
      if (steam > 0) {
        steam = Math.max(0, steam - dt / 2.5)
        busy = busy || steam > 0
      }
      return busy
    },
    rustle(id) {
      const thing = things.get(id)
      return thing?.rule.does === 'rustle' ? Math.min(1, thing.age / 0.12) * Math.exp(-Math.max(0, thing.age) * 1.3) : 0
    },
    steam: () => steam,
    settle() {
      for (const thing of things.values()) if (thing.moving) still(thing)
      steam = 0
    },
  }
}
