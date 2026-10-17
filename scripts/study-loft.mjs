// Generator for the Study Loft wallpaper: one room, three hours.
//   node scripts/study-loft.mjs public/wallpapers/study-loft-<phase>.svg <dusk|day|night>
// The SVGs in public/wallpapers are its output, byte for byte: change the
// room here, regenerate all three, and if an object moves, re-measure its
// hotspot (and the window glass) in src/features/room/presets.ts.
// Every shape is placed from the same constants and the same seeded random
// stream in every phase, so the hotspot map fits all three. A phase only
// changes palette, gradients and light layers, and never moves anything.
// Never call rnd() inside a phase-dependent branch.
import { writeFileSync } from 'node:fs'

const OUT = process.argv[2]
const PHASE = process.argv[3] || 'dusk'
if (!['dusk', 'day', 'night'].includes(PHASE)) throw new Error(`unknown phase ${PHASE}`)
const DUSK = PHASE === 'dusk'
const DAY = PHASE === 'day'
const NIGHT = PHASE === 'night'
const ph = (dusk, day, night) => (DUSK ? dusk : DAY ? day : night)

let seed = 20261017
function rnd() {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const r = (a, b) => a + (b - a) * rnd()
const n = (v) => Math.round(v * 10) / 10
const o2 = (v) => Math.round(v * 100) / 100
const pick = (arr) => arr[Math.floor(rnd() * arr.length)]
const pts = (list) => list.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')

// ---- phase light ------------------------------------------------------------
// RIM is the light that comes in through the window and catches the edges that
// face it: low gold sun at dusk, soft white daylight, cool moonlight at night.
const RIM = ph('#f0a868', '#fff2de', '#a8bcf0')
const RK = ph(1, 0.55, 0.6)
const rim = (op) => o2(op * RK)
const LAMP_ON = !DAY
const CAT_RIM = ph('#ffcf8a', '#fff0d8', '#ffcf8a')

// ---- layout constants -------------------------------------------------
const VP = { x: 960, y: 470 } // eye level / vanishing point
const GL = { x: 347, y: 93, w: 694, h: 534 } // window glass
const GX2 = GL.x + GL.w
const GY2 = GL.y + GL.h
const COLS = 4
const ROWS = 5
const PW = GL.w / COLS
const PH = GL.h / ROWS
const SUN = { x: 607, y: 360 } // centred in a pane, low over the rooftops
const MOON = { x: 954, y: 150 }
const DESK_BACK = 700
const DESK_FRONT = 822
const APRON = 34
const MON = { x: 1100, y: 470, w: 300, h: 182 } // monitor bezel
const SCR = { x: 1112, y: 482, w: 276, h: 156 } // screen (the live clock)

const out = []
const add = (s) => out.push(s)
const lit = [] // emissive layer: drawn above the night shade
const glow = (s) => lit.push(s)

// ---- defs -------------------------------------------------------------
function defs() {
  const bw = 60
  const bh = 23
  let bricks = ''
  const tones = ph(
    ['#55302a', '#4e2b25', '#5b342b', '#4a2823', '#603a2e', '#532f28', '#47261f', '#5e3229'],
    ['#8a4e3d', '#80473a', '#935542', '#7a4334', '#985c45', '#874c3c', '#733f31', '#925042'],
    ['#4e2c28', '#482824', '#53302a', '#442522', '#58362d', '#4c2b27', '#41231f', '#562f28'],
  )
  for (let row = 0; row < 8; row++) {
    const off = row % 2 ? -bw / 2 : 0
    for (let c = 0; c < 9; c++) {
      const x = c * bw + off
      const fill = pick(tones)
      bricks += `<rect x="${x + 1}" y="${row * bh + 1}" width="${bw - 2.4}" height="${bh - 2.4}" rx="1.5" fill="${fill}"/>`
      if (rnd() < 0.25) bricks += `<rect x="${x + 3}" y="${row * bh + 2}" width="${bw - 8}" height="2" fill="${ph('#7a4a38', '#c48a6c', '#6a4038')}" opacity="0.25"/>`
    }
  }
  let cork = ''
  for (let i = 0; i < 14; i++) {
    cork += `<circle cx="${n(r(0, 30))}" cy="${n(r(0, 30))}" r="${n(r(0.6, 1.4))}" fill="${pick(['#7f5534', '#c99566', '#8d603a'])}" opacity="0.7"/>`
  }
  const stops = (list) => list.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a === 1 ? '' : ` stop-opacity="${a}"`}/>`).join('')

  const sky = ph(
    [[0, '#211c4a'], [0.15, '#33295d'], [0.3, '#583c71'], [0.42, '#8d5177'], [0.52, '#c8696b'], [0.6, '#ee935b'], [0.66, '#ffc075'], [0.71, '#ffdc9c'], [0.8, '#ffc47c'], [1, '#f09a62']],
    [[0, '#5a93cb'], [0.2, '#77a9d8'], [0.42, '#a2c6e5'], [0.58, '#cbdfee'], [0.68, '#eee1d4'], [0.8, '#f5d8bf'], [1, '#f0ccb0']],
    [[0, '#070a1f'], [0.2, '#0c1130'], [0.4, '#151a42'], [0.55, '#21224e'], [0.65, '#33295a'], [0.75, '#46315e'], [0.88, '#382850'], [1, '#2a1f40']],
  )
  const cloudG = ph(
    [[0, '#4f3a6c'], [0.5, '#8e5576'], [0.85, '#d77d76'], [1, '#ffb782']],
    [[0, '#ffffff'], [0.5, '#f3f6fa'], [0.85, '#d9e2ed'], [1, '#c7d3e2']],
    [[0, '#161a3c'], [0.5, '#24264f'], [0.85, '#33305c'], [1, '#463864']],
  )
  const cloudW = ph(
    [[0, '#9a5a78'], [0.5, '#e08a72'], [0.85, '#ffc88a'], [1, '#fff0c0']],
    [[0, '#ffffff'], [0.5, '#f8f3ee'], [0.85, '#eadfd6'], [1, '#e2d2c6']],
    [[0, '#1d1f45'], [0.5, '#2b2953'], [0.85, '#3e3460'], [1, '#56406c']],
  )
  const haze1 = ph(['#ffd08c', 0.5, '#f7a46a', 0.2], ['#eef3f8', 0.55, '#e6edf4', 0.3], ['#4a3a6c', 0.4, '#5a3f6a', 0.28])
  const haze2 = ph(['#f6a66c', 0.38, '#e98c5c', 0.22], ['#dfe7ef', 0.24, '#d6dfe9', 0.14], ['#3a2a58', 0.3, '#4a3060', 0.25])

  return `<defs>
  <pattern id="brick" patternUnits="userSpaceOnUse" width="${bw * 8}" height="${bh * 8}" x="0" y="34">
    <rect width="${bw * 8}" height="${bh * 8}" fill="${ph('#331d19', '#5a3b30', '#2a1816')}"/>${bricks}
  </pattern>
  <pattern id="cork" patternUnits="userSpaceOnUse" width="30" height="30">
    <rect width="30" height="30" fill="#a5734a"/>${cork}
  </pattern>
  <filter id="grainF" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="7" stitchTiles="stitch"/>
    <feColorMatrix type="matrix" values="0 0 0 0 0.1  0 0 0 0 0.07  0 0 0 0 0.06  1.4 0 0 0 -0.62"/>
  </filter>
  <pattern id="grain" width="256" height="256" patternUnits="userSpaceOnUse">
    <rect width="256" height="256" filter="url(#grainF)"/>
  </pattern>
  <linearGradient id="sky" gradientUnits="userSpaceOnUse" x1="0" y1="${GL.y}" x2="0" y2="${GY2}">${stops(sky)}</linearGradient>
  <radialGradient id="sunGlow" gradientUnits="userSpaceOnUse" cx="${SUN.x}" cy="${SUN.y}" r="400">
    ${stops([[0, '#fff6d8'], [0.09, '#ffe7a8', 0.85], [0.25, '#ffc37a', 0.45], [0.55, '#ff9a66', 0.16], [1, '#ff8a60', 0]])}
  </radialGradient>
  <radialGradient id="glare" gradientUnits="userSpaceOnUse" cx="${SUN.x}" cy="${SUN.y}" r="150">
    ${stops([[0, '#fff4d0', 0.7], [0.45, '#ffd590', 0.22], [1, '#ffc070', 0]])}
  </radialGradient>
  <radialGradient id="dayGlow" gradientUnits="userSpaceOnUse" cx="${GL.x + 40}" cy="${GL.y - 30}" r="560">
    ${stops([[0, '#fffbf0', 0.75], [0.35, '#fff6e6', 0.3], [1, '#fff6e6', 0]])}
  </radialGradient>
  <radialGradient id="moonGlow" gradientUnits="userSpaceOnUse" cx="${MOON.x}" cy="${MOON.y}" r="190">
    ${stops([[0, '#e8ecff', 0.5], [0.12, '#c4ccf4', 0.28], [0.45, '#8f9ad8', 0.08], [1, '#8f9ad8', 0]])}
  </radialGradient>
  <linearGradient id="haze1" gradientUnits="userSpaceOnUse" x1="0" y1="380" x2="0" y2="600">
    ${stops([[0, haze1[0], 0], [0.42, haze1[0], haze1[1]], [1, haze1[2], haze1[3]]])}
  </linearGradient>
  <linearGradient id="haze2" gradientUnits="userSpaceOnUse" x1="0" y1="470" x2="0" y2="627">
    ${stops([[0, haze2[0], 0], [0.45, haze2[0], haze2[1]], [1, haze2[2], haze2[3]]])}
  </linearGradient>
  <linearGradient id="cloudG" x1="0" y1="0" x2="0" y2="1">${stops(cloudG)}</linearGradient>
  <linearGradient id="cloudW" x1="0" y1="0" x2="0" y2="1">${stops(cloudW)}</linearGradient>
  <radialGradient id="horizonGlow" cx="0.5" cy="0.5" r="0.5">
    ${stops(ph([[0, '#ffe2a0', 0.75], [0.5, '#ffc680', 0.3], [1, '#ffb070', 0]], [[0, '#fff8ee', 0.6], [0.5, '#fff1e2', 0.25], [1, '#fff1e2', 0]], [[0, '#a05a7a', 0.45], [0.5, '#7a4a78', 0.2], [1, '#7a4a78', 0]]))}
  </radialGradient>
  <radialGradient id="windowBloom" gradientUnits="userSpaceOnUse" cx="${ph(SUN.x + 60, 640, MOON.x - 80)}" cy="${ph(SUN.y + 60, 300, MOON.y + 160)}" r="620">
    ${stops(ph([[0, '#ffcf88', 0.3], [0.55, '#ffaa66', 0.11], [1, '#ffaa66', 0]], [[0, '#fff6ea', 0.2], [0.55, '#fff0dc', 0.08], [1, '#fff0dc', 0]], [[0, '#8ea0e8', 0.12], [0.55, '#7080d0', 0.04], [1, '#7080d0', 0]]))}
  </radialGradient>
  <linearGradient id="wallShade" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="0" y2="950">
    ${stops(ph([[0, '#120807', 0.62], [0.3, '#120807', 0.2], [0.7, '#120807', 0.08], [1, '#120807', 0.4]], [[0, '#1a0e0a', 0.42], [0.3, '#1a0e0a', 0.1], [0.7, '#1a0e0a', 0.02], [1, '#1a0e0a', 0.26]], [[0, '#0a0608', 0.62], [0.3, '#0a0608', 0.22], [0.7, '#0a0608', 0.1], [1, '#0a0608', 0.42]]))}
  </linearGradient>
  <radialGradient id="windowBounce" gradientUnits="userSpaceOnUse" cx="700" cy="660" r="900">
    ${stops(ph([[0, '#ff9f58', 0.32], [0.45, '#e9804a', 0.13], [1, '#e9804a', 0]], [[0, '#fff0da', 0.24], [0.45, '#ffe6c8', 0.09], [1, '#ffe6c8', 0]], [[0, '#6f86d8', 0.12], [0.45, '#5a6cc0', 0.05], [1, '#5a6cc0', 0]]))}
  </radialGradient>
  <radialGradient id="lampWall" gradientUnits="userSpaceOnUse" cx="1560" cy="560" r="${ph(420, 420, 470)}">
    ${stops([[0, '#ffb866', ph(0.3, 0, 0.42)], [0.5, '#ff9e50', ph(0.1, 0, 0.15)], [1, '#ff9e50', 0]])}
  </radialGradient>
  <radialGradient id="screenHalo" gradientUnits="userSpaceOnUse" cx="${SCR.x + SCR.w / 2}" cy="${SCR.y + SCR.h / 2}" r="${ph(320, 260, 360)}">
    ${stops([[0, '#86a2f2', ph(0.2, 0.08, 0.3)], [0.5, '#7f9cf0', ph(0.07, 0.03, 0.12)], [1, '#7f9cf0', 0]])}
  </radialGradient>
  <linearGradient id="screen" x1="0" y1="0" x2="0.3" y2="1">
    ${stops([[0, '#222b45'], [0.55, '#1a2034'], [1, '#151a2b']])}
  </linearGradient>
  <radialGradient id="screenGlow" cx="0.5" cy="0.45" r="0.65">
    ${stops([[0, '#4a5f96', ph(0.3, 0.2, 0.38)], [1, '#4a5f96', 0]])}
  </radialGradient>
  <linearGradient id="matSpill" gradientUnits="userSpaceOnUse" x1="0" y1="742" x2="0" y2="790">
    ${stops([[0, '#8fa8f0', ph(0.16, 0.06, 0.24)], [1, '#8fa8f0', 0]])}
  </linearGradient>
  <linearGradient id="deskTop" gradientUnits="userSpaceOnUse" x1="0" y1="${DESK_BACK}" x2="0" y2="${DESK_FRONT}">
    ${stops(ph([[0, '#3f2519'], [0.3, '#5f3a25'], [1, '#83522f']], [[0, '#6a4229'], [0.3, '#87573a'], [1, '#a46f45']], [[0, '#3a2219'], [0.3, '#583624'], [1, '#7a4c2e']]))}
  </linearGradient>
  <linearGradient id="apron" gradientUnits="userSpaceOnUse" x1="0" y1="${DESK_FRONT}" x2="0" y2="${DESK_FRONT + APRON}">
    ${stops(ph([[0, '#5a3622'], [1, '#2e1b12']], [[0, '#7a4c30'], [1, '#4a2c1c']], [[0, '#523220'], [1, '#2a1810']]))}
  </linearGradient>
  <linearGradient id="underDesk" gradientUnits="userSpaceOnUse" x1="0" y1="${DESK_FRONT + APRON}" x2="0" y2="1080">
    ${stops([[0, '#0b0605', ph(0.8, 0.62, 0.8)], [0.45, '#0b0605', ph(0.56, 0.4, 0.6)], [1, '#0b0605', ph(0.2, 0.1, 0.3)]])}
  </linearGradient>
  <radialGradient id="floorBounce" gradientUnits="userSpaceOnUse" cx="1520" cy="1130" r="${ph(700, 600, 680)}">
    ${stops([[0, '#ffae62', ph(0.26, 0, 0.22)], [0.5, '#f0904e', ph(0.1, 0, 0.09)], [1, '#f0904e', 0]])}
  </radialGradient>
  <radialGradient id="floorWindow" gradientUnits="userSpaceOnUse" cx="720" cy="1140" r="640">
    ${stops([[0, ph('#f0a060', '#fff0dc', '#8a9ae0'), ph(0.13, 0.12, 0.05)], [1, ph('#f0a060', '#fff0dc', '#8a9ae0'), 0]])}
  </radialGradient>
  <linearGradient id="sunPatch" gradientUnits="userSpaceOnUse" x1="0" y1="${ph(744, 708, 744)}" x2="0" y2="${ph(822, 760, 822)}">
    ${stops(ph([[0, '#f6b862', 0.62], [1, '#eaa452', 0.26]], [[0, '#fff3d6', 0.58], [1, '#fff0cc', 0.2]], [[0, '#000', 0], [1, '#000', 0]]))}
  </linearGradient>
  <radialGradient id="lampPool" cx="0.5" cy="0.5" r="0.5">
    ${stops([[0, '#ffd38a', ph(0.6, 0, 0.75)], [0.6, '#ffb860', ph(0.22, 0, 0.3)], [1, '#ffb860', 0]])}
  </radialGradient>
  <radialGradient id="bulb" cx="0.5" cy="0.5" r="0.5">
    ${stops([[0, '#fff4d0', 0.95], [0.35, '#ffd890', 0.45], [1, '#ffb860', 0]])}
  </radialGradient>
  <linearGradient id="lampCone" gradientUnits="userSpaceOnUse" x1="1620" y1="575" x2="1590" y2="790">
    ${stops([[0, '#ffdc96', ph(0.3, 0, 0.36)], [1, '#ffc878', 0]])}
  </linearGradient>
  <radialGradient id="clockFace" cx="0.42" cy="0.38" r="0.7">${stops([[0, '#f6eddb'], [1, '#d6c4a4']])}</radialGradient>
  <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#f4ead6'], [1, '#e0d2b6']])}</linearGradient>
  <linearGradient id="kraft" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#dcc6a0'], [1, '#c9ae84']])}</linearGradient>
  <linearGradient id="calSky" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#6e4a86'], [0.45, '#c8708a'], [0.8, '#f2a978'], [1, '#ffd398']])}</linearGradient>
  <linearGradient id="potG" x1="0" y1="0" x2="1" y2="0">${stops([[0, '#5a2e22'], [0.7, '#8a4630'], [1, '#b8683c']])}</linearGradient>
  <linearGradient id="glazeG" x1="0" y1="0" x2="1" y2="0">${stops([[0, '#140f0d'], [0.55, '#241a16'], [0.86, '#36281f'], [1, '#1c1411']])}</linearGradient>
  <linearGradient id="steel" x1="0" y1="0" x2="1" y2="0">${stops([[0, '#6d6460'], [0.5, '#a49890'], [1, '#5a524f']])}</linearGradient>
  <radialGradient id="vignette" gradientUnits="userSpaceOnUse" cx="900" cy="520" r="1180">
    ${stops([[0.5, '#140806', 0], [0.82, '#140806', ph(0.3, 0.16, 0.36)], [1, '#140806', ph(0.58, 0.36, 0.66)]])}
  </radialGradient>
  <linearGradient id="grade" x1="0" y1="0" x2="1" y2="0">
    ${stops(ph([[0, '#ffa860', 0.05], [0.6, '#ffa860', 0], [1, '#4a3878', 0.1]], [[0, '#fff2dc', 0.05], [0.6, '#fff2dc', 0], [1, '#9ab0d0', 0.05]], [[0, '#3a4a90', 0.08], [0.6, '#3a4a90', 0], [1, '#2a2a60', 0.1]]))}
  </linearGradient>
  <filter id="b1" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.2"/></filter>
  <filter id="b3" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
  <filter id="b6" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="b12" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="12"/></filter>
  <radialGradient id="rays" gradientUnits="userSpaceOnUse" cx="${SUN.x}" cy="${SUN.y}" r="900">
    ${stops([[0.25, '#ffd690', 0.24], [0.5, '#ffc878', 0.11], [0.75, '#ffc070', 0]])}
  </radialGradient>
  <mask id="outsideGlass" maskUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080">
    <rect width="1920" height="1080" fill="#fff"/>
    <rect x="${GL.x}" y="${GL.y}" width="${GL.w}" height="${GL.h}" fill="#000"/>
    <rect x="${MON.x}" y="${MON.y}" width="${MON.w}" height="${MON.h}" rx="8" fill="#000"/>
  </mask>
  <radialGradient id="hole" cx="0.5" cy="0.5" r="0.5">${stops([[0, '#000'], [0.45, '#000', 0.7], [1, '#000', 0]])}</radialGradient>
  <mask id="nightMask" maskUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080">
    <rect width="1920" height="1080" fill="#fff"/>
    <rect x="${GL.x}" y="${GL.y}" width="${GL.w}" height="${GL.h}" fill="#000"/>
    <rect x="${SCR.x}" y="${SCR.y}" width="${SCR.w}" height="${SCR.h}" fill="#000"/>
    <ellipse cx="1585" cy="700" rx="380" ry="250" fill="url(#hole)"/>
    <ellipse cx="1250" cy="610" rx="330" ry="230" fill="url(#hole)" opacity="0.55"/>
    <circle cx="315" cy="622" r="120" fill="url(#hole)" opacity="0.75"/>
    <circle cx="636" cy="748" r="80" fill="url(#hole)" opacity="0.45"/>
    <ellipse cx="215" cy="290" rx="120" ry="150" fill="url(#hole)" opacity="0.55"/>
    <ellipse cx="1500" cy="90" rx="460" ry="70" fill="url(#hole)" opacity="0.4"/>
    <ellipse cx="1500" cy="1090" rx="720" ry="190" fill="url(#hole)" opacity="0.45"/>
  </mask>
  <radialGradient id="picGlow" cx="0.5" cy="0.5" r="0.5">${stops([[0, '#ffb868', 0.22], [1, '#ffb868', 0]])}</radialGradient>
  <linearGradient id="picWash" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#ffe2a8', 0.36], [1, '#ffd890', 0]])}</linearGradient>
  <radialGradient id="flame" cx="0.5" cy="0.5" r="0.5">${stops([[0, '#ffe8b0', 0.8], [0.4, '#ffb860', 0.3], [1, '#ffb860', 0]])}</radialGradient>
  <radialGradient id="jarGlow" cx="0.5" cy="0.5" r="0.5">${stops([[0, '#ffcf7a', 0.42], [0.5, '#ffb860', 0.14], [1, '#ffb860', 0]])}</radialGradient>
  <clipPath id="glassClip"><rect x="${GL.x}" y="${GL.y}" width="${GL.w}" height="${GL.h}"/></clipPath>
  <clipPath id="scrClip"><rect x="${SCR.x}" y="${SCR.y}" width="${SCR.w}" height="${SCR.h}" rx="2"/></clipPath>
  ${heartDefs()}
</defs>`
}

// heart-shaped leaves, stem at origin, tip toward -y; right half lit
const HEART = 'M0 0C-4-3-13-2-13-11C-13-20-5-26 0-32C5-26 13-20 13-11C13-2 4-3 0 0Z'
const HEART_R = 'M0 0C4-3 13-2 13-11C13-20 5-26 0-32Z'
function heartDefs() {
  const one = (id, dark, light) =>
    `<g id="${id}"><path d="${HEART}" fill="${dark}"/><path d="${HEART_R}" fill="${light}"/><path d="M0-2V-28" stroke="#24402a" stroke-width="0.9" opacity="0.6"/><path d="M13-11C13-20 5-26 0-32" stroke="${RIM}" stroke-width="1.3" fill="none" opacity="${rim(0.55)}"/></g>`
  return one('hC', '#2f5a35', '#4f8450') + one('hT', '#2d5233', '#467a48') + one('hH', '#2a4a30', '#3f6c43')
}
const heart = (id, x, y, s, rot) => `<use href="#${id}" transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${o2(s)})"/>`

// ---- wall + ceiling ---------------------------------------------------
function wall() {
  add(`<rect width="1920" height="1080" fill="${ph('#22130f', '#3a2219', '#1c100e')}"/>`)
  add(`<rect x="0" y="34" width="1920" height="916" fill="url(#brick)"/>`)
  // weathered bricks, merged into a few paths by tone
  const bins = {}
  for (let k = 0; k < 70; k++) {
    const R = Math.floor(r(0, 39))
    const C = Math.floor(r(0, 33))
    const x = C * 60 + (R % 2 ? -30 : 0) + 1
    const y = 34 + R * 23 + 1
    const light = rnd() < 0.55
    const op = light ? r(0.18, 0.32) : r(0.2, 0.35)
    const key = `${light ? 'l' : 'd'}${op < 0.26 ? 0.2 : 0.3}`
    bins[key] = (bins[key] || '') + `M${x} ${y}h57.6v20.6h-57.6z`
  }
  for (const [key, d] of Object.entries(bins)) {
    const light = key[0] === 'l'
    add(`<path d="${d}" fill="${light ? ph('#8a5440', '#b87a5e', '#7a4a3c') : ph('#1e0f0c', '#3e2219', '#140a0a')}" opacity="${key.slice(1)}"/>`)
  }
  add(`<rect x="0" y="34" width="1920" height="916" fill="url(#wallShade)"/>`)
  add(`<rect x="0" y="34" width="1920" height="916" fill="url(#windowBounce)"/>`)
  add(`<rect x="0" y="34" width="1920" height="916" fill="url(#lampWall)"/>`)
  add(`<rect x="880" y="230" width="740" height="660" fill="url(#screenHalo)"/>`)
  // ceiling + beam
  add(`<rect x="0" y="0" width="1920" height="36" fill="${ph('#170d0b', '#2a1a14', '#100909')}"/>`)
  add(`<rect x="0" y="20" width="1920" height="22" fill="${ph('#2a1914', '#46302a', '#1e1210')}"/>`)
  add(`<rect x="0" y="20" width="1920" height="1.5" fill="${ph('#6e4733', '#a07a60', '#4a3a40')}" opacity="0.55"/>`)
  add(`<rect x="0" y="42" width="1920" height="6" fill="#0b0504" opacity="0.4" filter="url(#b3)"/>`)
  // conduit along the wall top with clamps
  add(`<rect x="1060" y="52" width="860" height="6" rx="3" fill="#1a1214"/>`)
  add(`<rect x="1060" y="52" width="860" height="1.5" fill="${ph('#7a5a48', '#a89080', '#5a5a70')}" opacity="0.5"/>`)
  let clamps = ''
  for (let x = 1120; x < 1920; x += 190) clamps += `M${x} 49h8v12h-8z`
  add(`<path d="${clamps}" fill="#241a1b"/>`)
}

// ---- window -----------------------------------------------------------
function skyline(x0, x1, minTop, maxTop, minW, maxW) {
  const list = []
  let x = x0 - 12
  while (x < x1 + 12) {
    const w = r(minW, maxW)
    list.push({ x, w, top: r(minTop, maxTop) })
    x += w - r(0, 6)
  }
  return list
}

const CLOUD_EDGE = ph(['#ffe2b0', 0.6], ['#ffffff', 0.5], ['#a0a8e0', 0.22])
function cloud(x, y, w, h, bumps, grad = 'cloudG', op = 1) {
  const widths = Array.from({ length: bumps }, () => r(0.5, 1.5))
  const total = widths.reduce((a, b) => a + b, 0)
  const top = [[x, y]]
  let cx = x
  widths.forEach((wk, k) => {
    cx += (wk / total) * w
    const t = (cx - x) / w
    const prof = Math.pow(Math.sin(t * Math.PI), 0.8) * (0.75 + 0.25 * Math.sin(t * 5 + x))
    top.push([cx, k === bumps - 1 ? y : y - h * prof * r(0.6, 1)])
  })
  let d = `M${n(x)} ${n(y)}`
  for (let k = 0; k < bumps; k++) {
    const [x1, y1] = top[k]
    const [x2, y2] = top[k + 1]
    const lift = (x2 - x1) * r(0.22, 0.4)
    d += ` Q${n((x1 + x2) / 2)} ${n(Math.min(y1, y2) - lift)} ${n(x2)} ${n(y2)}`
  }
  d += ` C${n(x + w * 0.7)} ${n(y + h * 0.2)} ${n(x + w * 0.3)} ${n(y + h * 0.12)} ${n(x)} ${n(y)} Z`
  const opk = o2(op * ph(1, 0.92, 0.7))
  return `<g opacity="${opk}"><path d="${d}" fill="url(#${grad})" filter="url(#b1)"/><path d="M${n(x + w * 0.08)} ${n(y + h * 0.06)} C${n(x + w * 0.35)} ${n(y + h * 0.18)} ${n(x + w * 0.7)} ${n(y + h * 0.2)} ${n(x + w * 0.95)} ${n(y + h * 0.02)}" stroke="${CLOUD_EDGE[0]}" stroke-width="1.4" fill="none" opacity="${CLOUD_EDGE[1]}"/></g>`
}
function streak(x, y, w, th, color, op) {
  return `<path d="M${n(x)} ${n(y)} Q${n(x + w * 0.5)} ${n(y - th)} ${n(x + w)} ${n(y + th * 0.2)} Q${n(x + w * 0.5)} ${n(y + th * 0.5)} ${n(x)} ${n(y)} Z" fill="${color}" opacity="${op}" filter="url(#b1)"/>`
}
// a second, private stream for the night stars so the main one never shifts
function starField() {
  let s = 99
  const q = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const list = []
  for (let k = 0; k < 64; k++) {
    const x = GL.x + 8 + q() * (GL.w - 16)
    const y = GL.y + 6 + Math.pow(q(), 1.6) * 300
    const big = q()
    if (Math.hypot(x - MOON.x, y - MOON.y) < 40) continue
    list.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${big > 0.93 ? 1.6 : big > 0.7 ? 1.1 : 0.7}" opacity="${o2(0.35 + q() * 0.55)}"/>`)
  }
  return list.join('')
}

function windowArt() {
  add(`<rect x="0" y="0" width="1500" height="1000" fill="url(#windowBloom)"/>`)
  // soft cast shadow of the deep window reveal on the brick
  add(`<rect x="292" y="52" width="784" height="618" rx="6" fill="#0c0605" opacity="${ph(0.5, 0.4, 0.5)}" filter="url(#b12)"/>`)
  const o = { x1: 300, y1: 58, x2: 1060, y2: 650 }
  const i = { x1: 333, y1: 79, x2: 1055, y2: 641 }
  add(`<polygon points="${pts([[o.x1, o.y1], [o.x2, o.y1], [i.x2, i.y1], [i.x1, i.y1]])}" fill="${ph('#1a0f0d', '#3a251d', '#100a0b')}"/>`)
  add(`<polygon points="${pts([[o.x1, o.y1], [i.x1, i.y1], [i.x1, i.y2], [o.x1, o.y2]])}" fill="${ph('#2c1914', '#58372a', '#1c1214')}"/>`)
  add(`<polygon points="${pts([[o.x2, o.y1], [o.x2, o.y2], [i.x2, i.y2], [i.x2, i.y1]])}" fill="${ph('#c47a4a', '#b58268', '#3e3a56')}"/>`)

  // --- sky and city, clipped to the glass
  add(`<g clip-path="url(#glassClip)">`)
  add(`<rect x="${GL.x}" y="${GL.y}" width="${GL.w}" height="${GL.h}" fill="url(#sky)"/>`)
  if (DUSK) {
    let st = ''
    for (const [x, y, s] of [[420, 120, 1.3], [612, 108, 1], [744, 142, 1.4], [930, 118, 1.1], [1004, 160, 0.9], [858, 176, 0.8], [470, 168, 0.8]]) st += `<circle cx="${x}" cy="${y}" r="${s}"/>`
    add(`<g fill="#fff6e0" opacity="0.75">${st}</g>`)
    add(`<circle cx="${SUN.x}" cy="${SUN.y}" r="330" fill="url(#sunGlow)"/>`)
    add(`<circle cx="${SUN.x}" cy="${SUN.y}" r="70" fill="#ffe2a0" opacity="0.35" filter="url(#b12)"/>`)
    add(`<circle cx="${SUN.x}" cy="${SUN.y}" r="40" fill="#fff0c4" opacity="0.55" filter="url(#b6)"/>`)
    add(`<circle cx="${SUN.x}" cy="${SUN.y}" r="29" fill="#fff7e2"/>`)
  }
  if (DAY) add(`<rect x="${GL.x}" y="${GL.y}" width="${GL.w}" height="${GL.h}" fill="url(#dayGlow)"/>`)
  if (NIGHT) {
    add(`<g fill="#f4f2ff">${starField()}</g>`)
    add(`<circle cx="${MOON.x}" cy="${MOON.y}" r="190" fill="url(#moonGlow)"/>`)
    add(`<circle cx="${MOON.x}" cy="${MOON.y}" r="19" fill="#f6f2e2"/>`)
    add(`<circle cx="${MOON.x + 6}" cy="${MOON.y - 5}" r="4" fill="#d9d4c4" opacity="0.6"/><circle cx="${MOON.x - 6}" cy="${MOON.y + 6}" r="3" fill="#d9d4c4" opacity="0.5"/><circle cx="${MOON.x - 3}" cy="${MOON.y - 8}" r="2" fill="#d9d4c4" opacity="0.5"/>`)
    add(`<path d="M${MOON.x - 19} ${MOON.y} A19 19 0 0 0 ${MOON.x + 12} ${MOON.y + 15} A22 22 0 0 1 ${MOON.x - 19} ${MOON.y}Z" fill="#b8b4a8" opacity="0.35"/>`)
  }
  add(`<ellipse cx="${SUN.x + 120}" cy="468" rx="560" ry="80" fill="url(#horizonGlow)"/>`)
  // clouds: banks up high, wisps near the horizon
  add(cloud(340, 192, 360, 26, 6, 'cloudG', 0.9))
  add(cloud(640, 214, 200, 16, 4, 'cloudG', 0.8))
  add(cloud(790, 156, 260, 22, 5, 'cloudG', 0.75))
  add(cloud(905, 246, 150, 14, 3, 'cloudG', 0.7))
  add(streak(360, 132, 260, 6, ph('#6a4a7a', '#ffffff', '#262a55'), ph(0.6, 0.55, 0.5)))
  add(streak(700, 118, 300, 5, ph('#5e4476', '#ffffff', '#22264e'), ph(0.55, 0.5, 0.5)))
  add(cloud(392, 298, 130, 10, 3, 'cloudW', 0.8))
  add(cloud(650, 322, 210, 12, 4, 'cloudW', 0.85))
  add(streak(600, 346, 260, 4, ph('#ffd29a', '#ffffff', '#3a3060'), ph(0.7, 0.5, 0.45)))
  add(cloud(830, 352, 160, 9, 3, 'cloudW', 0.65))
  add(streak(352, 416, 200, 4, ph('#ffd8a0', '#fff6ec', '#4a3866'), ph(0.55, 0.5, 0.4)))
  add(streak(860, 428, 180, 4, ph('#ffcf96', '#fff6ec', '#4a3866'), ph(0.5, 0.5, 0.4)))
  if (!NIGHT) {
    let bd = ''
    for (const [x, y, s] of [[800, 276, 1], [820, 264, 0.8], [836, 282, 0.7]]) bd += `M${x} ${y}q${4 * s} ${-4 * s} ${8 * s} 0q${4 * s} ${-4 * s} ${8 * s} 0`
    add(`<path d="${bd}" stroke="${ph('#3b2541', '#46506a', '')}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`)
  }

  // far skyline, hazy; a slender tower crosses the sun
  let far = ''
  const farList = skyline(GL.x, GX2, 420, 470, 18, 54)
  for (const b of farList) far += `M${n(b.x)} ${n(b.top)}h${n(b.w)}V${GY2}H${n(b.x)}z`
  far += `M652 318h18v310h-18zM659 296h4v24h-4zM742 372h30v256h-30zM742 372l15-22 15 22zM968 388h26v240h-26zM420 392h34v236h-34z`
  add(`<path d="${far}" fill="${ph('#e59a7e', '#b4c3d4', '#2e2b55')}" opacity="${ph(0.78, 0.9, 0.92)}"/>`)
  if (DAY) {
    // late-morning sun from the upper left: towers get a lit face and a shaded side
    let shade = ''
    let lit = ''
    for (const [x, top, w] of [[652, 318, 18], [742, 372, 30], [968, 388, 26], [420, 392, 34]]) {
      shade += `M${n(x + w * 0.58)} ${top}h${n(w * 0.42)}V${GY2}h${n(-w * 0.42)}z`
      lit += `M${x} ${top}h1.6V${GY2}h-1.6z`
    }
    for (const [k, b] of farList.entries()) if (k % 2) shade += `M${n(b.x + b.w * 0.7)} ${n(b.top)}h${n(b.w * 0.3)}V${GY2}h${n(-b.w * 0.3)}z`
    add(`<path d="${shade}" fill="#8193ad" opacity="0.32"/>`)
    add(`<path d="${lit}M742 372l15-22v4l-13 19z" fill="#f4f8fc" opacity="0.7"/>`)
  }
  if (NIGHT) {
    // aircraft warning light on the tall tower
    glow(`<circle cx="661" cy="296" r="6" fill="#ff6a5a" opacity="0.35" filter="url(#b3)"/><circle cx="661" cy="296" r="1.8" fill="#ff8a7a"/>`)
  }
  add(`<rect x="${GL.x}" y="380" width="${GL.w}" height="250" fill="url(#haze1)"/>`)

  // mid skyline with first lights
  let mid = ''
  let midWin = ''
  const midLit = ph(0.09, 0.28, 0.2)
  const midList = []
  for (const b of skyline(GL.x, GX2, 452, 500, 28, 76)) {
    midList.push(b)
    mid += `M${n(b.x)} ${n(b.top)}h${n(b.w)}V${GY2}H${n(b.x)}z`
    if (rnd() < 0.3) mid += `M${n(b.x + b.w * 0.3)} ${n(b.top - 8)}h${n(b.w * 0.25)}v9h${n(-b.w * 0.25)}z`
    for (let wy = b.top + 8; wy < GY2; wy += 11) {
      for (let wx = b.x + 5; wx < b.x + b.w - 6; wx += 9) {
        const v = rnd()
        if (v < midLit) midWin += `M${n(wx)} ${n(wy)}h3.2v4.2h-3.2z`
      }
    }
  }
  add(`<path d="${mid}" fill="${ph('#9a5872', '#9aa6b8', '#1f1a3a')}"/>`)
  if (DAY) {
    // mid-distance blocks in mixed stone, each with a lit face and a shaded flank
    const tints = ['#c9b8a2', '#a9b6c6', '#bda394', '#b4bcc6', '#c6b49a']
    const byTint = {}
    let flank = ''
    let tops = ''
    midList.forEach((b, k) => {
      const t = tints[(k * 3 + 1) % tints.length]
      byTint[t] = (byTint[t] || '') + `M${n(b.x)} ${n(b.top)}h${n(b.w)}V${GY2}H${n(b.x)}z`
      flank += `M${n(b.x + b.w * 0.74)} ${n(b.top)}h${n(b.w * 0.26)}V${GY2}h${n(-b.w * 0.26)}z`
      tops += `M${n(b.x)} ${n(b.top)}h${n(b.w * 0.74)}v1.4h${n(-b.w * 0.74)}z`
    })
    for (const [t, d] of Object.entries(byTint)) add(`<path d="${d}" fill="${t}" opacity="0.55"/>`)
    add(`<path d="${flank}" fill="#56627a" opacity="0.3"/>`)
    add(`<path d="${tops}" fill="#fffaf0" opacity="0.6"/>`)
  }
  add(`<path d="${midWin}" fill="${ph('#ffd79a', '#5c6880', '#ffd79a')}" opacity="${ph(0.7, 0.4, 0.85)}"/>`)
  add(`<rect x="${GL.x}" y="470" width="${GL.w}" height="160" fill="url(#haze2)"/>`)

  // near rooftops: silhouettes, rim light, windows lit unevenly
  const near = [
    { x: 340, w: 120, top: 560 },
    { x: 456, w: 150, top: 588 },
    { x: 600, w: 160, top: 540 },
    { x: 756, w: 118, top: 576 },
    { x: 870, w: 180, top: 552 },
  ]
  const nearLit = ph(0.3, 0, 0.56)
  const warm = ph(['#ffc46e', '#ffd99a', '#f0a05e', '#c8d6ff'], ['', '', '', ''], ['#ffc46e', '#ffdb9c', '#f2a462', '#bccdff'])
  let nb = ''
  const winBy = {}
  let nWinDark = ''
  let nWinRefl = ''
  let rims = ''
  const pushWin = (c, d) => (winBy[c] = (winBy[c] || '') + d)
  for (const b of near) {
    nb += `M${b.x} ${b.top}h${b.w}V${GY2 + 4}H${b.x}z`
    nb += `M${b.x - 3} ${b.top - 6}h${b.w + 6}v7h${-(b.w + 6)}z`
    rims += `M${b.x - 3} ${b.top - 6}h${b.w + 6}v1.6h${-(b.w + 6)}z`
    const mood = rnd() // some buildings are busier than others
    for (let wy = b.top + 12; wy < GY2 - 4; wy += 19) {
      const floor = rnd() // whole floors switch on together
      for (let wx = b.x + 9; wx < b.x + b.w - 12; wx += 17) {
        const v = rnd()
        const w = rnd()
        const chance = nearLit * (0.35 + mood * 0.9) * (floor < 0.3 ? 0.3 : 1.15)
        if (v < chance) {
          const c = w < 0.5 ? warm[0] : w < 0.8 ? warm[1] : w < 0.94 ? warm[2] : warm[3]
          // drawn blinds: a few windows glow only in their lower half
          pushWin(c, w > 0.38 && w < 0.46 ? `M${wx} ${wy + 5}h8v5h-8z` : `M${wx} ${wy}h8v10h-8z`)
        } else if (DAY && w > 0.78) nWinRefl += `M${wx} ${wy}h8v10h-8z`
        else nWinDark += `M${wx} ${wy}h8v10h-8z`
      }
    }
  }
  // water tower standing right under the sun
  const T = -34
  nb += `M${650 + T} 508h4v34h-4zM${694 + T} 508h4v34h-4zM${671 + T} 508h4v34h-4z`
  nb += `M${640 + T} 512L${708 + T} 512L${708 + T} 480Q${674 + T} 474 ${640 + T} 480ZM${636 + T} 482L${674 + T} 452L${712 + T} 482ZM${672 + T} 444h3v10h-3z`
  rims += `M${640 + T} 481h1.6v31h-1.6z`
  nb += `M478 572h34v18h-34zM520 578h22v12h-22zM790 556h12v22h-12zM808 562h10v16h-10z`
  nb += `M960 510h2.4v44h-2.4zM950 522h22v2h-22zM954 532h14v2h-14zM396 540h26v22h-26z`
  add(`<path d="${nb}" fill="${ph('#38202d', '#5e6274', '#110c1a')}"/>`)
  if (DAY) {
    // near blocks in sun: brick, cream stone, red brick, concrete, sandstone
    const faces = [['#b27c62', '#cf9e82'], ['#d4c4a8', '#eadcc4'], ['#9e5a48', '#bf7a64'], ['#a7adb4', '#c8ccd2'], ['#c39c76', '#dcbc96']]
    near.forEach((b, k) => {
      const [face, cap] = faces[k]
      add(`<rect x="${b.x}" y="${b.top}" width="${b.w}" height="${GY2 + 4 - b.top}" fill="${face}"/>`)
      add(`<rect x="${b.x - 3}" y="${b.top - 6}" width="${b.w + 6}" height="7" fill="${cap}"/>`)
    })
    let flank = ''
    let cornice = ''
    let edge = ''
    for (const b of near) {
      flank += `M${b.x + b.w - 16} ${b.top}h16V${GY2 + 4}h-16z`
      cornice += `M${b.x} ${b.top + 1}h${b.w}v6h${-b.w}z`
      edge += `M${b.x} ${b.top + 7}h2V${GY2 + 4}h-2z`
    }
    add(`<path d="${flank}" fill="#3a2a34" opacity="0.26"/>`)
    add(`<path d="${cornice}" fill="#2a1e26" opacity="0.24"/>`)
    add(`<path d="${edge}" fill="#fff6e6" opacity="0.35"/>`)
    // the water tower: weathered timber, lit on its sunward side
    add(`<path d="M${640 + T} 512L${708 + T} 512L${708 + T} 480Q${674 + T} 474 ${640 + T} 480Z" fill="#7e5a42"/>`)
    add(`<path d="M${640 + T} 512L${662 + T} 512L${662 + T} 477Q${650 + T} 478 ${640 + T} 480Z" fill="#a27858"/>`)
    add(`<path d="M${640 + T} 490H${708 + T}M${640 + T} 502H${708 + T}" stroke="#4a3428" stroke-width="1.4" opacity="0.7"/>`)
    add(`<path d="M${636 + T} 482L${674 + T} 452L${712 + T} 482Z" fill="#5c5258"/><path d="M${636 + T} 482L${674 + T} 452L${670 + T} 482Z" fill="#7a7076"/>`)
  }
  add(`<path d="M${646 + T} 528H${702 + T}" stroke="${ph('#3a2230', '#4a5266', '#0c0912')}" stroke-width="2"/>`)
  // rooftop terrace tree on the right building
  add(`<g fill="${ph('#38202d', '#56744a', '#110c1a')}"><circle cx="1008" cy="532" r="17"/><circle cx="992" cy="540" r="12"/><circle cx="1024" cy="542" r="11"/><rect x="1006" y="540" width="4" height="14"/></g>`)
  if (DAY) add(`<g fill="#7a9a5e"><circle cx="1003" cy="527" r="10"/><circle cx="989" cy="537" r="6"/></g>`)
  add(`<path d="${nWinDark}" fill="${ph('#2a1822', '#3a465c', '#0a0712')}" opacity="${ph(0.6, 0.9, 0.6)}"/>`)
  if (nWinRefl) add(`<path d="${nWinRefl}" fill="#c4d4e6" opacity="0.7"/>`)
  for (const [c, d] of Object.entries(winBy)) {
    add(`<path d="${d}" fill="${c}"/>`)
    add(`<path d="${d}" fill="${c}" opacity="0.45" filter="url(#b3)"/>`)
  }
  add(`<path d="${rims}" fill="${ph('#f2a868', '#f2f0ea', '#6c78b0')}" opacity="${ph(1, 0.6, 0.55)}"/>`)
  add(`<path d="M${637 + T} 481L${674 + T} 453" stroke="${ph('#f2a868', '#f2f0ea', '#6c78b0')}" stroke-width="1.6" fill="none" opacity="${ph(1, 0.6, 0.55)}"/>`)
  // terrace string lights
  let tl = ''
  for (let k = 0; k <= 10; k++) {
    const x = 880 + k * 15
    const y = 545 - 6 * Math.sin((k / 10) * Math.PI)
    tl += `<circle cx="${n(x)}" cy="${n(y + 6)}" r="1.4"/>`
  }
  add(`<g fill="${ph('#ffe2a0', '#59606e', '#ffe2a0')}">${tl}</g>`)
  // faint glass sheen
  add(`<polygon points="${pts([[GL.x + 40, GY2], [GL.x + 250, GL.y], [GL.x + 330, GL.y], [GL.x + 120, GY2]])}" fill="#ffffff" opacity="${ph(0.035, 0.06, 0.03)}"/>`)
  add(`<polygon points="${pts([[GL.x + 470, GY2], [GL.x + 640, GL.y], [GL.x + 670, GL.y], [GL.x + 500, GY2]])}" fill="#ffffff" opacity="${ph(0.03, 0.05, 0.025)}"/>`)
  add(`</g>`)

  // --- slim steel frame: 4 x 5 panes, a heavier transom over the opening light
  const fr = ph('#1d1416', '#2a2022', '#120d0f')
  add(`<path fill-rule="evenodd" fill="${fr}" d="M${i.x1} ${i.y1} H${i.x2} V${i.y2} H${i.x1} Z M${GL.x} ${GL.y} V${GY2} H${GX2} V${GL.y} Z"/>`)
  let bars = ''
  let edges = ''
  for (let c = 1; c < COLS; c++) {
    const x = GL.x + c * PW
    bars += `M${n(x - 3)} ${GL.y}h6v${GL.h}h-6z`
    edges += `M${n(x - 3)} ${GL.y}h1v${GL.h}h-1z`
  }
  for (let rr = 1; rr < ROWS; rr++) {
    const y = GL.y + rr * PH
    const thick = rr === 2 ? 10 : 6
    bars += `M${GL.x} ${n(y - thick / 2)}h${GL.w}v${thick}h${-GL.w}z`
    edges += `M${GL.x} ${n(y - thick / 2)}h${GL.w}v1h${-GL.w}z`
  }
  add(`<path d="${bars}" fill="${fr}"/>`)
  add(`<path d="${edges}" fill="${RIM}" opacity="${rim(0.4)}"/>`)
  add(`<rect x="${GL.x}" y="${GL.y}" width="${GL.w}" height="${GL.h}" fill="none" stroke="${RIM}" stroke-opacity="${rim(0.35)}" stroke-width="1"/>`)
  add(`<rect x="${i.x1}" y="${i.y1}" width="${i.x2 - i.x1}" height="${i.y2 - i.y1}" fill="none" stroke="#3a2a28" stroke-width="1.5"/>`)
  // small dark latch on the transom
  add(`<rect x="${n(GL.x + 2 * PW - 8)}" y="${n(GL.y + 2 * PH - 1.5)}" width="16" height="4" rx="1.5" fill="#4a3a2c"/><rect x="${n(GL.x + 2 * PW - 7)}" y="${n(GL.y + 2 * PH - 1.5)}" width="14" height="1" fill="#8a6a48" opacity="0.6"/>`)
  if (!NIGHT) add(`<rect x="${GL.x}" y="${GL.y}" width="${GL.w}" height="${GL.h}" fill="none" stroke="${ph('#ffc880', '#ffffff', '')}" stroke-width="12" opacity="${ph(0.16, 0.1, 0)}" filter="url(#b6)"/>`)
  if (DUSK) add(`<circle cx="${SUN.x}" cy="${SUN.y}" r="150" fill="url(#glare)"/>`)

  // sill ledge
  add(`<polygon points="${pts([[290, 648], [1070, 648], [1078, 660], [282, 660]])}" fill="${ph('#b47448', '#b08262', '#5e4246')}"/>`)
  add(`<rect x="282" y="648" width="796" height="1.5" fill="${ph('#ffd096', '#fff4e4', '#9aaee0')}" opacity="0.6"/>`)
  add(`<rect x="282" y="660" width="796" height="13" fill="${ph('#4d2c1f', '#5e3a2a', '#2a1a16')}"/>`)
  add(`<rect x="282" y="673" width="796" height="10" fill="#0c0605" opacity="0.45" filter="url(#b3)"/>`)
  // candle in a glass at the sill's left end
  add(`<rect x="304" y="630" width="22" height="19" rx="2" fill="#efe2c8"/>`)
  add(`<rect x="304" y="630" width="22" height="3" fill="#fff4dc"/>`)
  add(`<path d="M300 622 L330 622 L328 650 L302 650 Z" fill="none" stroke="#fff0d0" stroke-opacity="0.5" stroke-width="1.2"/>`)
  add(`<line x1="315" y1="630" x2="315" y2="624" stroke="#3a2a20" stroke-width="1.2"/>`)
  if (LAMP_ON) {
    glow(`<circle cx="315" cy="618" r="${ph(34, 0, 46)}" fill="url(#flame)"/>`)
    glow(`<path d="M300 622 L330 622 L328 650 L302 650 Z" fill="#ffe7b8" opacity="0.25"/>`)
    glow(`<path d="M315 610 Q320 618 315 624 Q310 618 315 610 Z" fill="#ffd27a"/><path d="M315 615 Q317 619 315 623 Q313 619 315 615 Z" fill="#fff6dc"/>`)
  } else {
    add(`<path d="M300 622 L330 622 L328 650 L302 650 Z" fill="#ffffff" opacity="0.12"/>`)
  }
}

// ---- wall objects -------------------------------------------------------
function dropShadow(x, y, w, h, rx = 3, op = 0.5, dx = 5, dy = 8) {
  return `<rect x="${x + dx}" y="${y + dy}" width="${w}" height="${h}" rx="${rx}" fill="#0b0504" opacity="${o2(op * ph(1, 0.75, 1))}" filter="url(#b6)"/>`
}

function qmark(cx, cy, s, fill) {
  return `<g fill="${fill}"><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(5 * s)}"/><path d="M${n(cx + 4.6 * s)} ${n(cy + 1 * s)} Q${n(cx + 4 * s)} ${n(cy + 9 * s)} ${n(cx - 4 * s)} ${n(cy + 12 * s)} Q${n(cx + 1 * s)} ${n(cy + 7 * s)} ${n(cx - 1 * s)} ${n(cy + 4 * s)} Z"/></g>`
}

// a line of handwriting: an uneven wave with the odd loop, never legible
function script(x, y, len, seedK) {
  let d = `M${n(x)} ${n(y)}`
  let cx = x
  let k = 0
  while (cx < x + len - 6) {
    const step = 4 + ((k * 7 + seedK * 3) % 5) * 0.8
    const amp = 1.6 + ((k * 5 + seedK) % 4) * 0.7
    const up = k % 2 ? 1 : -1
    if ((k + seedK) % 7 === 3) d += ` c2 ${n(-amp * 2.6)} 5 ${n(-amp * 2.6)} 3 0` // ascender loop
    d += ` q${n(step / 2)} ${n(up * amp)} ${n(step)} 0`
    cx += step
    k++
  }
  return d
}

function quoteFrame() {
  const x = 142
  const y = 196
  const w = 146
  const h = 236
  if (LAMP_ON) glow(`<circle cx="${x + w / 2}" cy="${y + 50}" r="175" fill="url(#picGlow)"/>`)
  add(dropShadow(x, y, w, h, 2, 0.55))
  add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#1b1416"/>`)
  add(`<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" fill="none" stroke="#4a3a38" stroke-width="1"/>`)
  add(`<rect x="${x + w - 3}" y="${y + 4}" width="2" height="${h - 8}" fill="${RIM}" opacity="${rim(0.5)}"/>`)
  add(`<rect x="${x + 9}" y="${y + 9}" width="${w - 18}" height="${h - 18}" fill="#d8c6a4"/>`)
  const px = x + 20
  const py = y + 22
  const pw = w - 40
  const pH = h - 44
  add(`<rect x="${px}" y="${py}" width="${pw}" height="${pH}" fill="#e6d6b8"/>`)
  add(`<rect x="${px}" y="${py}" width="${pw}" height="${pH}" fill="none" stroke="#a8916e" stroke-opacity="0.4"/>`)
  add(`<rect x="${px + 6}" y="${py + 6}" width="${pw - 12}" height="${pH - 12}" fill="none" stroke="#b5546b" stroke-width="1" stroke-opacity="0.6"/>`)
  add(qmark(px + 22, py + 26, 1.4, '#b5546b'))
  add(qmark(px + 40, py + 26, 1.4, '#b5546b'))
  let ink = ''
  ;[0.86, 0.7, 0.8, 0.56].forEach((f, k) => (ink += script(px + 16, py + 66 + k * 15, (pw - 32) * f, k + 1)))
  add(`<path d="${ink}" stroke="#5e4a40" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>`)
  add(`<path d="${script(px + pw - 46, py + 136, 30, 5)}" stroke="#b5546b" stroke-width="1.5" fill="none" stroke-linecap="round" opacity="0.85"/>`)
  // small botanical sprig
  const sx = px + 26
  const sy = py + pH - 14
  add(`<path d="M${sx} ${sy} Q${sx + 6} ${sy - 22} ${sx + 2} ${sy - 40}" stroke="#7d8f6a" stroke-width="1.6" fill="none"/>`)
  for (const [lx, ly, rot] of [[sx + 4, sy - 12, 40], [sx + 6, sy - 22, -40], [sx + 4, sy - 32, 35]]) {
    add(`<ellipse cx="${lx}" cy="${ly}" rx="7" ry="3" fill="#9aae84" transform="rotate(${rot} ${lx} ${ly})"/>`)
  }
  add(`<circle cx="${sx + 2}" cy="${sy - 42}" r="3.4" fill="#b5546b"/>`)
  // glass reflection
  add(`<polygon points="${pts([[x + 9, y + 64], [x + 64, y + 9], [x + 90, y + 9], [x + 9, y + 96]])}" fill="#ffffff" opacity="0.06"/>`)
  // brass picture light
  if (LAMP_ON) glow(`<polygon points="${pts([[x + 26, y - 10], [x + w - 26, y - 10], [x + w + 6, y + 160], [x - 6, y + 160]])}" fill="url(#picWash)" filter="url(#b6)"/>`)
  add(`<rect x="${x + w / 2 - 3}" y="${y - 34}" width="6" height="18" rx="2" fill="#8a6a40"/>`)
  add(`<path d="M${x + w / 2} ${y - 18} Q${x + w / 2} ${y - 6} ${x + w / 2 - 6} ${y - 4}" stroke="#a88050" stroke-width="3" fill="none"/>`)
  add(`<rect x="${x + 22}" y="${y - 14}" width="${w - 44}" height="11" rx="5.5" fill="#b08a52"/>`)
  add(`<rect x="${x + 24}" y="${y - 13}" width="${w - 48}" height="3" rx="1.5" fill="#f2d49a" opacity="0.7"/>`)
  if (LAMP_ON) glow(`<rect x="${x + 26}" y="${y - 5}" width="${w - 52}" height="2.5" rx="1.2" fill="#fff2c8"/>`)
  else add(`<rect x="${x + 26}" y="${y - 5}" width="${w - 52}" height="2.5" rx="1.2" fill="#6a5434"/>`)
}

function card(x, y, w, h, rot, fill, lines = 2, lineColor = '#a8977f') {
  let s = `<g transform="rotate(${rot} ${x + w / 2} ${y + h / 2})">`
  s += `<rect x="${x + 3}" y="${y + 4}" width="${w}" height="${h}" fill="#1a0c06" opacity="0.35" filter="url(#b3)"/>`
  s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${fill}"/>`
  for (let k = 0; k < lines; k++) s += `<rect x="${x + 7}" y="${y + 14 + k * 9}" width="${n((w - 14) * (k % 2 ? 0.65 : 0.9))}" height="2.6" rx="1.3" fill="${lineColor}" opacity="0.8"/>`
  return s + `</g>`
}
function pin(x, y, color) {
  return `<circle cx="${x + 1.5}" cy="${y + 2}" r="4.5" fill="#000" opacity="0.3"/><circle cx="${x}" cy="${y}" r="4.6" fill="${color}"/><circle cx="${x - 1.4}" cy="${y - 1.5}" r="1.5" fill="#fff" opacity="0.55"/>`
}

// goals: a cork board whose roadmap climbs to a summit
const BOARD = { x: 1092, y: 146, w: 296, h: 246 }
function pinboard() {
  const { x, y, w, h } = BOARD
  add(dropShadow(x, y, w, h, 4, 0.55, 6, 10))
  add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#4b2f20"/>`)
  add(`<rect x="${x}" y="${y}" width="${w}" height="3" rx="1.5" fill="#9a6a45" opacity="0.7"/>`)
  add(`<rect x="${x}" y="${y + 4}" width="2" height="${h - 8}" fill="${RIM}" opacity="${rim(0.35)}"/>`)
  add(`<rect x="${x + 12}" y="${y + 12}" width="${w - 24}" height="${h - 24}" fill="url(#cork)"/>`)
  add(`<rect x="${x + 12}" y="${y + 12}" width="${w - 24}" height="${h - 24}" fill="#2a160c" opacity="0.18"/>`)
  add(`<rect x="${x + 12}" y="${y + 12}" width="${w - 24}" height="5" fill="#000" opacity="0.18"/>`)
  // polaroid: where it all started
  add(`<g transform="rotate(-6 1147 207)">
    <rect x="1121" y="177" width="56" height="64" fill="#1a0c06" opacity="0.35" filter="url(#b3)" transform="translate(3 4)"/>
    <rect x="1118" y="174" width="58" height="66" rx="1.5" fill="#f2ebdc"/>
    <rect x="1123" y="179" width="48" height="44" fill="#e9a274"/>
    <circle cx="1156" cy="194" r="6" fill="#ffe0a0"/>
    <polygon points="1123,223 1140,198 1151,210 1160,202 1171,223" fill="#5a4470"/>
  </g>`)
  add(pin(1147, 178, '#c44a4a'))
  // roadmap: ascending cards joined by a purple string
  for (const [cx, cy, rot] of [[1122, 314, -3], [1186, 276, 2], [1250, 240, -2]]) add(card(cx, cy, 60, 42, rot, '#efe4cf'))
  // the summit card: a purple mountain with a flag on top
  const sx = 1306
  const sy = 166
  add(`<g transform="rotate(3 ${sx + 33} ${sy + 29})">
    <rect x="${sx + 3}" y="${sy + 4}" width="66" height="58" fill="#1a0c06" opacity="0.35" filter="url(#b3)"/>
    <rect x="${sx}" y="${sy}" width="66" height="58" rx="1.5" fill="#e6dcf2"/>
    <rect x="${sx + 4}" y="${sy + 4}" width="58" height="50" fill="#d2c2ea"/>
    <polygon points="${pts([[sx + 4, sy + 54], [sx + 22, sy + 32], [sx + 30, sy + 40], [sx + 40, sy + 20], [sx + 62, sy + 54]])}" fill="#7a5aa6"/>
    <polygon points="${pts([[sx + 4, sy + 54], [sx + 22, sy + 32], [sx + 34, sy + 54]])}" fill="#5e4486"/>
    <polygon points="${pts([[sx + 40, sy + 20], [sx + 34.5, sy + 31], [sx + 38, sy + 29], [sx + 41, sy + 32], [sx + 45, sy + 29]])}" fill="#f4eefb"/>
    <path d="M${sx + 40} ${sy + 21}V${sy + 7}" stroke="#3a2a3a" stroke-width="1.4"/>
    <polygon points="${pts([[sx + 40, sy + 7], [sx + 51, sy + 10.5], [sx + 40, sy + 14]])}" fill="#e8b84e"/>
  </g>`)
  add(`<path d="M1152 316 C1172 304 1192 294 1216 278 S1258 256 1280 242 S1322 208 1339 172" stroke="#7a5aa6" stroke-width="1.8" fill="none" stroke-linecap="round"/>`)
  for (const [px, py] of [[1152, 316], [1216, 278], [1280, 242], [1339, 170]]) add(pin(px, py, '#7a5aa6'))
  // sticky + star + a small note
  add(card(1318, 298, 46, 46, 6, '#c7b3e3', 3, '#6a4e94'))
  add(pin(1341, 300, '#e0b04a'))
  add(`<path d="M1240 328 l4 8 9 1 -7 6 2 9 -8 -5 -8 5 2 -9 -7 -6 9 -1 z" fill="#e8b84e" opacity="0.9"/>`)
  add(card(1182, 328, 44, 34, -4, '#efe4cf', 2))
  add(pin(1204, 330, '#4a78b8'))
}

const CLOCK = { x: 1490, y: 222 }
function clock() {
  const { x: cx, y: cy } = CLOCK
  add(`<circle cx="${cx + 5}" cy="${cy + 8}" r="70" fill="#0b0504" opacity="${ph(0.55, 0.42, 0.55)}" filter="url(#b6)"/>`)
  add(`<circle cx="${cx}" cy="${cy}" r="70" fill="#221a1c"/>`)
  add(`<circle cx="${cx}" cy="${cy}" r="69" fill="none" stroke="#6a5550" stroke-width="1" opacity="0.6"/>`)
  add(`<path d="M${cx - 69} ${cy} A69 69 0 0 1 ${cx - 20} ${cy - 66}" stroke="${RIM}" stroke-width="1.6" fill="none" opacity="${rim(0.45)}"/>`)
  add(`<circle cx="${cx}" cy="${cy}" r="62" fill="#3f8c8a"/>`)
  add(`<circle cx="${cx}" cy="${cy}" r="57" fill="url(#clockFace)"/>`)
  let big = ''
  let small = ''
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * Math.PI * 2
    const isBig = k % 5 === 0
    const r1 = isBig ? 45 : 50
    const seg = `M${n(cx + r1 * Math.sin(a))} ${n(cy - r1 * Math.cos(a))}L${n(cx + 53 * Math.sin(a))} ${n(cy - 53 * Math.cos(a))}`
    if (isBig) big += seg
    else small += seg
  }
  add(`<path d="${big}" stroke="#2e2628" stroke-width="3" stroke-linecap="round"/><path d="${small}" stroke="#2e2628" stroke-width="1" stroke-linecap="round"/>`)
  const hand = (deg, len, wdt, color, tail = 8) => {
    const a = (deg * Math.PI) / 180
    return `<line x1="${n(cx - tail * Math.sin(a))}" y1="${n(cy + tail * Math.cos(a))}" x2="${n(cx + len * Math.sin(a))}" y2="${n(cy - len * Math.cos(a))}" stroke="${color}" stroke-width="${wdt}" stroke-linecap="round"/>`
  }
  // the hands follow the hour each picture shows
  const [hh, mm, ss] = ph([200, 240, 118], [305, 60, 200], [325, 300, 40])
  add(`<g opacity="0.25" transform="translate(2 3)">${hand(hh, 29, 5.5, '#000')}${hand(mm, 42, 3.5, '#000')}</g>`)
  add(hand(hh, 29, 5.5, '#2a2224'))
  add(hand(mm, 42, 3.5, '#2a2224', 10))
  add(hand(ss, 47, 1.5, '#2f7a78', 14))
  add(`<circle cx="${cx}" cy="${cy}" r="4.5" fill="#2a2224"/><circle cx="${cx}" cy="${cy}" r="2" fill="#3f8c8a"/>`)
  add(`<path d="M${cx - 42} ${cy - 21} A48 48 0 0 1 ${cx + 10} ${cy - 48}" stroke="#ffffff" stroke-width="7" fill="none" opacity="0.13" stroke-linecap="round"/>`)
}

// calendar: a dusk landscape on top, the month below
const CAL = { x: 1600, y: 150, w: 156, h: 244 }
function calendar() {
  const { x, y, w, h } = CAL
  add(`<path d="M${x + 34} ${y - 4} L${x + w / 2} ${y - 24} L${x + w - 34} ${y - 4}" stroke="#0e0808" stroke-width="1.3" fill="none" opacity="0.8"/>`)
  add(`<circle cx="${x + w / 2}" cy="${y - 25}" r="3" fill="#9a7a62"/>`)
  add(dropShadow(x, y, w, h, 3, 0.55))
  add(`<rect x="${x + 2}" y="${y + 5}" width="${w}" height="${h - 3}" rx="2" fill="#c8b798"/>`)
  add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="url(#paper)"/>`)
  add(`<rect x="${x}" y="${y}" width="2" height="${h}" fill="${RIM}" opacity="${rim(0.3)}"/>`)
  // berry binding strip + wire rings
  add(`<rect x="${x}" y="${y}" width="${w}" height="12" rx="2" fill="#9b3d5a"/>`)
  add(`<rect x="${x}" y="${y + 10}" width="${w}" height="2" fill="#7a2c45"/>`)
  let rings = ''
  for (let k = 0; k < 9; k++) rings += `M${x + 14 + k * 16} ${y - 6}v12`
  add(`<path d="${rings}" stroke="#2b2224" stroke-width="2.6" stroke-linecap="round"/><path d="${rings}" stroke="#9a8e88" stroke-width="0.8" stroke-linecap="round" transform="translate(-0.6 0)"/>`)
  // picture: hills under a setting sun
  const ix = x + 9
  const iy = y + 18
  const iw = w - 18
  const ih = 70
  add(`<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="url(#calSky)"/>`)
  add(`<circle cx="${ix + iw * 0.66}" cy="${iy + ih * 0.6}" r="9" fill="#ffe6ae"/>`)
  add(`<polygon points="${pts([[ix, iy + ih * 0.72], [ix + iw * 0.22, iy + ih * 0.42], [ix + iw * 0.4, iy + ih * 0.62], [ix + iw * 0.55, iy + ih * 0.5], [ix + iw * 0.8, iy + ih * 0.7], [ix + iw, iy + ih * 0.56], [ix + iw, iy + ih], [ix, iy + ih]])}" fill="#8a557e"/>`)
  add(`<path d="M${ix} ${iy + ih * 0.86} Q${ix + iw * 0.3} ${iy + ih * 0.7} ${ix + iw * 0.6} ${iy + ih * 0.84} T${ix + iw} ${iy + ih * 0.8} V${iy + ih} H${ix} Z" fill="#5e2c48"/>`)
  add(`<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="none" stroke="#000" stroke-opacity="0.12"/>`)
  // month name + weekday row
  add(`<rect x="${x + 12}" y="${y + 98}" width="52" height="6" rx="3" fill="#9b3d5a"/>`)
  add(`<rect x="${x + 70}" y="${y + 99}" width="24" height="4" rx="2" fill="#9b3d5a" opacity="0.45"/>`)
  const cw = (w - 20) / 7
  let wk = ''
  for (let c = 0; c < 7; c++) wk += `M${n(x + 10 + c * cw + 4)} ${y + 113}h${n(cw - 8)}v2.4h${n(-(cw - 8))}z`
  add(`<path d="${wk}" fill="#9b3d5a" opacity="0.55"/>`)
  // dates: past days struck through, today filled, one date circled
  let cells = ''
  let nums = ''
  let strikes = ''
  let extra = ''
  const today = [2, 3]
  for (let rr = 0; rr < 5; rr++) {
    for (let c = 0; c < 7; c++) {
      if (rr === 4 && c > 2) continue
      const gx = x + 10 + c * cw + 1.5
      const gy = y + 122 + rr * 23
      const cwI = cw - 3
      const isToday = rr === today[0] && c === today[1]
      const past = rr < today[0] || (rr === today[0] && c < today[1])
      if (isToday) extra += `<rect x="${n(gx)}" y="${gy}" width="${n(cwI)}" height="19" rx="2" fill="#9b3d5a"/><rect x="${n(gx + 3)}" y="${gy + 3}" width="5" height="2.4" fill="#f6dce4"/>`
      else {
        cells += `M${n(gx)} ${gy}h${n(cwI)}v19h${n(-cwI)}z`
        nums += `M${n(gx + 3)} ${gy + 3}h${(rr * 7 + c) % 3 ? 5 : 3}v2.4h${(rr * 7 + c) % 3 ? -5 : -3}z`
      }
      if (past) strikes += `M${n(gx + 3)} ${gy + 16}L${n(gx + cwI - 3)} ${gy + 4}`
      if (rr === 3 && c === 5) extra += `<ellipse cx="${n(gx + cwI / 2)}" cy="${gy + 9.5}" rx="11" ry="11.5" fill="none" stroke="#9b3d5a" stroke-width="1.6" transform="rotate(-8 ${n(gx + cwI / 2)} ${gy + 9.5})"/>`
      if ((rr === 4 && c === 1) || (rr === 1 && c === 5)) extra += `<circle cx="${n(gx + cwI / 2)}" cy="${gy + 14}" r="2" fill="#9b3d5a"/>`
    }
  }
  add(`<path d="${cells}" fill="#e8dcc3"/>`)
  add(`<path d="${nums}" fill="#6e5a50" opacity="0.45"/>`)
  add(`<path d="${strikes}" stroke="#9b3d5a" stroke-width="1.1" stroke-linecap="round" opacity="0.36"/>`)
  add(extra)
  // page curl
  add(`<path d="M${x + w} ${y + h - 22} L${x + w} ${y + h} L${x + w - 22} ${y + h} Z" fill="#b8a585"/>`)
  add(`<path d="M${x + w} ${y + h - 22} L${x + w - 22} ${y + h} L${x + w - 14} ${y + h - 18} Z" fill="#f5ecda"/>`)
}

// habits: a kraft sheet on a clipboard, ticks inked by hand
const HAB = { x: 1418, y: 330, w: 152, h: 148 }
function habits() {
  const { x, y, w, h } = HAB
  add(`<circle cx="${x + w / 2}" cy="${y - 12}" r="3" fill="#9a7a62"/>`)
  add(dropShadow(x, y, w, h, 6, 0.55))
  add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#8e6440"/>`)
  add(`<rect x="${x}" y="${y}" width="${w}" height="2.5" rx="1.2" fill="#d9a46c" opacity="0.7"/>`)
  add(`<rect x="${x}" y="${y + 4}" width="2" height="${h - 8}" fill="${RIM}" opacity="${rim(0.35)}"/>`)
  add(`<rect x="${x + 8}" y="${y + 10}" width="${w - 16}" height="${h - 18}" rx="2" fill="url(#kraft)"/>`)
  // faint linen weave
  let weave = ''
  for (let k = 0; k < 13; k++) weave += `M${x + 9} ${y + 14 + k * 10}h${w - 18}`
  add(`<path d="${weave}" stroke="#8a6a44" stroke-width="0.6" opacity="0.18"/>`)
  // binder clip holding the sheet
  add(`<path d="M${x + w / 2 - 9} ${y - 10} L${x + w / 2 - 12} ${y + 4} M${x + w / 2 + 9} ${y - 10} L${x + w / 2 + 12} ${y + 4}" stroke="#a8a4a0" stroke-width="1.6" fill="none"/>`)
  add(`<rect x="${x + w / 2 - 15}" y="${y + 2}" width="30" height="13" rx="2" fill="#1f1a1c"/>`)
  // header: sprout + an inked title
  const spx = x + 24
  const spy = y + 36
  add(`<path d="M${spx} ${spy} q0 -8 0 -12" stroke="#3f7a4b" stroke-width="1.8" fill="none"/>`)
  add(`<path d="M${spx} ${spy - 10} q-9 -1 -11 -9 q9 -1 11 9 z" fill="#5f9a62"/><path d="M${spx} ${spy - 12} q5 -8 13 -7 q-3 8 -13 7 z" fill="#7fb07a"/>`)
  add(`<path d="${script(x + 44, y + 30, 58, 2)}" stroke="#4a3a2c" stroke-width="1.5" fill="none" stroke-linecap="round" opacity="0.75"/>`)
  add(`<path d="M${x + 44} ${y + 38}h56" stroke="#3f7a4b" stroke-width="1.2" opacity="0.6"/>`)
  // ruled columns, today's column washed green
  const c0 = x + 46
  const step = 13.5
  let rules = ''
  for (let c = 0; c <= 7; c++) rules += `M${n(c0 - step / 2 + c * step)} ${y + 48}v${h - 64}`
  add(`<rect x="${n(c0 - step / 2 + 5 * step)}" y="${y + 48}" width="${step}" height="${h - 64}" fill="#4f8a5b" opacity="0.12"/>`)
  add(`<path d="${rules}" stroke="#7a5a3a" stroke-width="0.7" opacity="0.35"/>`)
  const rows = ['1111110', '1101111', '1111100', '0111011']
  const icons = ['#4f8a5b', '#c98a2e', '#4a78b8', '#b5546b']
  let ticks = ''
  let misses = ''
  rows.forEach((row, ri) => {
    const ry = y + 60 + ri * 20
    add(`<circle cx="${x + 20}" cy="${ry}" r="3.6" fill="${icons[ri]}" opacity="0.85"/><path d="M${x + 27} ${ry}h7" stroke="#4a3a2c" stroke-width="1.3" stroke-linecap="round" opacity="0.6"/>`)
    for (let c = 0; c < 6; c++) {
      const dx = c0 + c * step
      const j = ((ri * 7 + c * 3) % 5) - 2 // a hand never ticks the same way twice
      if (row[c] === '1') ticks += `M${n(dx - 4 + j * 0.3)} ${n(ry + 0.5)}l${n(2.8 + j * 0.2)} ${n(3.4 - j * 0.2)}l${n(5.6 - j * 0.3)} ${n(-8 + j * 0.4)}`
      else misses += `M${n(dx - 2)} ${ry}h4`
    }
  })
  add(`<path d="${ticks}" stroke="#3a7448" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`)
  add(`<path d="${misses}" stroke="#8a6a48" stroke-width="1.4" stroke-linecap="round" opacity="0.6"/>`)
  // a green pen hangs from the clip on a string
  add(`<path d="M${x + w / 2 + 14} ${y + 9} Q${x + w - 6} ${y + 18} ${x + w - 13} ${y + 56}" stroke="#d8cfc0" stroke-width="1" fill="none" opacity="0.8"/>`)
  add(`<g transform="rotate(4 ${x + w - 13} ${y + 56})"><rect x="${x + w - 16}" y="${y + 56}" width="6" height="56" rx="2.5" fill="#3f7a4b"/><rect x="${x + w - 16}" y="${y + 56}" width="2" height="56" rx="1" fill="#8fc49a" opacity="0.5"/><rect x="${x + w - 16}" y="${y + 56}" width="6" height="9" rx="2" fill="#2a4a32"/><polygon points="${pts([[x + w - 16, y + 112], [x + w - 10, y + 112], [x + w - 13, y + 120]])}" fill="#d9c9a8"/></g>`)
}

function stringLights() {
  let wire = ''
  let bulbs = ''
  for (const [a, b] of [[1072, 1350], [1350, 1640], [1640, 1930]]) {
    const sag = 34
    wire += `M${a} 60 Q${(a + b) / 2} ${60 + sag * 2} ${b} 60`
    for (let k = 1; k < 9; k++) {
      const t = k / 9
      const x = (1 - t) * (1 - t) * a + 2 * (1 - t) * t * ((a + b) / 2) + t * t * b
      const y = (1 - t) * (1 - t) * 60 + 2 * (1 - t) * t * (60 + sag * 2) + t * t * 60
      bulbs += `<circle cx="${n(x)}" cy="${n(y + 5)}" r="3"/>`
    }
  }
  add(`<path d="${wire}" stroke="#120b0b" stroke-width="1.3" fill="none"/>`)
  if (LAMP_ON) {
    glow(`<g fill="#ffcf7a" opacity="${ph(0.55, 0, 0.75)}" filter="url(#b6)">${bulbs}</g>`)
    glow(`<g fill="#fff0c6">${bulbs}</g>`)
  } else add(`<g fill="#e4dccb" opacity="0.75">${bulbs}</g>`)
}

function hangingPlant() {
  add(`<path d="M1856 36 L1826 330 M1856 36 L1886 330 M1856 36 L1856 330" stroke="#c9b08a" stroke-width="1.5" fill="none" opacity="0.75"/>`)
  add(`<path d="M1838 300 L1874 300" stroke="#c9b08a" stroke-width="3" opacity="0.6"/>`)
  let stems = ''
  let leaves = ''
  for (const [vx, vy, drift, len, count] of [[1832, 340, -10, 250, 7], [1848, 344, 4, 320, 8], [1866, 342, 12, 280, 7], [1882, 338, 18, 190, 5]]) {
    stems += `M${vx} ${vy}`
    for (let k = 1; k <= count; k++) {
      const y = vy + (len / count) * k
      const x = vx + (drift * k) / count + Math.sin(k * 1.9 + vx) * 7
      stems += `L${n(x)} ${n(y)}`
      leaves += heart('hH', x, y, 0.75 - k * 0.03, 180 + (k % 2 ? -1 : 1) * 60)
    }
  }
  add(`<path d="${stems}" stroke="#25402a" stroke-width="1.4" fill="none"/>`)
  add(leaves)
  add(`<path d="M1822 330 L1890 330 L1882 372 Q1856 386 1830 372 Z" fill="#d8c8ae"/>`)
  add(`<path d="M1822 330 L1890 330 L1888 338 L1824 338 Z" fill="#b8a688"/>`)
  add(`<path d="M1826 342 L1830 370" stroke="#f2e6d0" stroke-width="3" opacity="0.6"/>`)
  for (const [x, y, sc, rot] of [[1834, 334, 0.9, -60], [1848, 330, 1, -20], [1864, 330, 1, 20], [1878, 334, 0.9, 60]]) add(heart('hH', x, y, sc, rot))
}

function bookshelf() {
  add(`<rect x="0" y="140" width="124" height="800" fill="#1d110d"/>`)
  add(`<rect x="110" y="140" width="14" height="800" fill="#4a2d1e"/>`)
  add(`<rect x="121" y="140" width="3" height="800" fill="${RIM}" opacity="${rim(0.5)}"/>`)
  add(`<rect x="0" y="134" width="128" height="10" fill="#3e2619"/>`)
  // dark, quiet spines: desktop icons sit over this column
  const tones = ['#4a2e2a', '#2f3e3d', '#56483a', '#3a3244', '#5a4432', '#2a3a30', '#665a4a', '#4e2a30', '#433a34']
  const byTone = {}
  let bands = ''
  let shelfD = ''
  let shelfHi = ''
  let prev = 144
  for (const sy of [270, 400, 530, 660, 790, 920]) {
    let x = 4
    while (x < 106) {
      const bw = r(9, 17)
      const bh = r(sy - prev - 46, sy - prev - 14)
      if (x + bw > 108) break
      const t = pick(tones)
      byTone[t] = (byTone[t] || '') + `M${n(x)} ${n(sy - bh)}h${n(bw)}v${n(bh)}h${n(-bw)}z`
      if (rnd() < 0.5) bands += `M${n(x)} ${n(sy - bh + 10)}h${n(bw)}v2.5h${n(-bw)}z`
      x += bw + r(0.5, 2)
    }
    shelfD += `M0 ${sy}h112v8h-112z`
    shelfHi += `M0 ${sy}h112v1.5h-112z`
    prev = sy
  }
  for (const [t, d] of Object.entries(byTone)) add(`<path d="${d}" fill="${t}"/>`)
  add(`<path d="${bands}" fill="#c8a878" opacity="0.28"/>`)
  add(`<path d="${shelfD}" fill="#3e2619"/><path d="${shelfHi}" fill="#8a5a3a" opacity="0.6"/>`)
  add(`<rect x="0" y="140" width="124" height="800" fill="#0c0605" opacity="${ph(0.38, 0.22, 0.4)}"/>`)
}

// ---- under desk & floor -----------------------------------------------
function underDesk() {
  const y0 = DESK_FRONT + APRON
  add(`<rect x="0" y="940" width="1920" height="140" fill="${ph('#2b1a12', '#4a3020', '#24160f')}"/>`)
  let planks = ''
  for (let x = -900; x < 2900; x += 74) {
    const xb = VP.x + (x - VP.x) * ((1080 - VP.y) / (940 - VP.y))
    planks += `M${x} 940L${n(xb)} 1080`
  }
  add(`<path d="${planks}" stroke="#160c08" stroke-width="2" opacity="0.6"/>`)
  // kilim rug in perspective, kept quiet behind the taskbar
  add(`<polygon points="430,962 1500,962 1660,1080 280,1080" fill="${ph('#6a3830', '#84483a', '#5a302a')}"/>`)
  add(`<polygon points="456,972 1474,972 1626,1080 314,1080" fill="none" stroke="#b8956e" stroke-width="3" opacity="0.4"/>`)
  add(`<polygon points="480,984 1450,984 1592,1080 346,1080" fill="none" stroke="#3c5c5a" stroke-width="5" opacity="0.5"/>`)
  let dia = ['', '', '']
  let k = 0
  for (let cx = 470; cx < 1480; cx += 66) dia[k++ % 3] += `M${cx} 1006l22 16-22 16-22-16z`
  ;['#3c5450', '#9a7e60', '#8a6a3a'].forEach((c, i) => add(`<path d="${dia[i]}" fill="${c}" opacity="0.42"/>`))
  add(`<path d="M434 958H1498" stroke="#b8956e" stroke-width="8" stroke-dasharray="1.4 7.6" opacity="0.45"/>`)
  // skirting
  add(`<rect x="0" y="926" width="1920" height="14" fill="${ph('#2a1912', '#46301f', '#22140e')}"/>`)
  add(`<rect x="0" y="926" width="1920" height="1.5" fill="#6a4630" opacity="0.5"/>`)
  // woven basket holding two rolled kraft blueprints tied with a band
  for (const [cx, cy, rot, len, rad, tone] of [[1214, 930, -13, 84, 10, '#a68a64'], [1248, 936, 9, 74, 9, '#b89a70']]) {
    add(`<g transform="rotate(${rot} ${cx} ${cy + 30})">
      <rect x="${cx - rad}" y="${cy - len / 2 + 30}" width="${rad * 2}" height="${len}" rx="${rad * 0.4}" fill="${tone}"/>
      <rect x="${cx - rad}" y="${cy - len / 2 + 30}" width="${rad * 0.7}" height="${len}" fill="#000" opacity="0.18"/>
      <ellipse cx="${cx}" cy="${cy - len / 2 + 30}" rx="${rad}" ry="${rad * 0.42}" fill="#cdb48e"/>
      <ellipse cx="${cx}" cy="${cy - len / 2 + 30}" rx="${rad * 0.55}" ry="${rad * 0.22}" fill="none" stroke="#8a6e4c" stroke-width="1"/>
      <rect x="${cx - rad}" y="${cy - len / 2 + 50}" width="${rad * 2}" height="4" fill="#7a3a3c"/>
    </g>`)
  }
  add(`<path d="M1168 962 L1292 962 L1282 1064 L1178 1064 Z" fill="#6e4c2e"/>`)
  let weave = ''
  for (let y = 972; y < 1062; y += 9) weave += `M${n(1168 + (y - 962) * 0.1)} ${y}H${n(1292 - (y - 962) * 0.1)}`
  add(`<path d="${weave}" stroke="#4e3420" stroke-width="2" opacity="0.7"/>`)
  add(`<ellipse cx="1230" cy="962" rx="62" ry="7" fill="#8e6842"/><ellipse cx="1230" cy="963" rx="56" ry="4.5" fill="#2a1a10"/>`)
  // drawer cabinet
  add(`<polygon points="1460,${y0} 1474,${y0} 1474,1080 1452,1080" fill="#24160f"/>`)
  add(`<rect x="1474" y="${y0}" width="220" height="${1080 - y0}" fill="${ph('#3b2418', '#5a3824', '#34201a')}"/>`)
  for (const dy of [y0 + 2, y0 + 74, y0 + 146]) {
    add(`<rect x="1482" y="${dy + 4}" width="204" height="64" rx="2" fill="${ph('#452a1c', '#6a4430', '#3c2418')}" stroke="#24150e" stroke-width="2"/>`)
    add(`<rect x="1560" y="${dy + 30}" width="48" height="7" rx="3.5" fill="#b8925a"/>`)
  }
  // steel trestle legs
  add(`<rect x="398" y="${y0}" width="14" height="${940 - y0}" fill="#141012"/>`)
  add(`<rect x="340" y="${y0}" width="22" height="${1080 - y0}" fill="#181214"/>`)
  add(`<rect x="340" y="${y0}" width="2.5" height="${1080 - y0}" fill="${RIM}" opacity="${rim(0.5)}"/>`)
  add(`<rect x="1408" y="${y0}" width="14" height="${940 - y0}" fill="#141012"/>`)
  add(`<rect x="0" y="${y0}" width="1920" height="${1080 - y0}" fill="url(#underDesk)"/>`)
  // light that spills over the desk edge: warm from the lamp, a little from the window
  add(`<rect x="0" y="${y0}" width="1920" height="${1080 - y0}" fill="url(#floorWindow)"/>`)
  if (DUSK) add(`<rect x="0" y="${y0}" width="1920" height="${1080 - y0}" fill="url(#floorBounce)"/>`)
  if (NIGHT) glow(`<rect x="0" y="${y0}" width="1920" height="${1080 - y0}" fill="url(#floorBounce)"/>`)
  // brass drawer pulls catch the lamp
  if (LAMP_ON) glow(`<path d="M1562 ${y0 + 34}h44M1562 ${y0 + 106}h44M1562 ${y0 + 178}h44" stroke="#ffd79a" stroke-width="1.4" opacity="${ph(0.55, 0, 0.5)}" stroke-linecap="round"/>`)
}

// ---- desk -------------------------------------------------------------
function desk() {
  const lx = (y) => VP.x + (225 - VP.x) * ((y - VP.y) / (DESK_BACK - VP.y))
  add(`<polygon points="${pts([[225, DESK_BACK], [1940, DESK_BACK], [1940, DESK_FRONT], [lx(DESK_FRONT), DESK_FRONT]])}" fill="url(#deskTop)"/>`)
  let grain = ''
  for (let k = 0; k < 26; k++) {
    const y = r(DESK_BACK + 6, DESK_FRONT - 4)
    const x = r(150, 1700)
    grain += `M${n(x)} ${n(y)}L${n(x + r(120, 420))} ${n(y + r(-1, 1))}`
  }
  add(`<path d="${grain}" stroke="#2a170e" stroke-width="1.2" opacity="0.22"/>`)
  add(`<rect x="225" y="${DESK_BACK}" width="1700" height="12" fill="#0c0605" opacity="0.5" filter="url(#b3)"/>`)
}

function sunPatches() {
  if (NIGHT) return
  // window light on the desk; mullion shadows converge on the point below the light
  const V = { x: ph(SUN.x, 430, 0), y: VP.y }
  const at = (xw, y) => V.x + (xw - V.x) * ((y - V.y) / (DESK_BACK - V.y))
  const bandsY = ph([[744, 782], [790, 822]], [[708, 730], [736, 760]], [])
  let p = ''
  for (let c = 0; c < COLS; c++) {
    const xa = GL.x + c * PW + 3
    const xb = GL.x + (c + 1) * PW - 3
    for (const [y1, y2] of bandsY) p += `M${pts([[at(xa, y1), y1], [at(xb, y1), y1], [at(xb, y2), y2], [at(xa, y2), y2]]).replace(/ /g, 'L')}Z`
  }
  add(`<path d="${p}" fill="${ph('#f0a650', '#fff0d0', '')}" opacity="${ph(0.22, 0.2, 0)}" filter="url(#b6)"/>`)
  add(`<path d="${p}" fill="url(#sunPatch)" filter="url(#b3)"/>`)
}

function apron() {
  const y = DESK_FRONT
  add(`<rect x="-10" y="${y}" width="1940" height="${APRON}" fill="url(#apron)"/>`)
  add(`<rect x="-10" y="${y}" width="1940" height="2" fill="${ph('#e8a868', '#f6dcc0', '#9a8aa0')}" opacity="${ph(0.75, 0.6, 0.5)}"/>`)
  add(`<rect x="-10" y="${y + APRON}" width="1940" height="10" fill="#050202" opacity="0.5" filter="url(#b3)"/>`)
}

// ---- desk items ---------------------------------------------------------
function pothos() {
  add(`<ellipse cx="364" cy="760" rx="40" ry="8" fill="#0c0605" opacity="0.45" filter="url(#b3)"/>`)
  add(`<path d="M334 704 L394 704 L386 758 Q364 766 342 758 Z" fill="url(#potG)"/>`)
  add(`<rect x="330" y="698" width="68" height="10" rx="3" fill="#a85c3c"/>`)
  add(`<rect x="330" y="698" width="68" height="2" rx="1" fill="${RIM}" opacity="${rim(0.6)}"/>`)
  let stems = ''
  let leaves = ''
  for (const [vx, vy, drift, len, count] of [[338, 708, -30, 210, 7], [392, 708, 26, 180, 6], [364, 712, -8, 250, 8]]) {
    stems += `M${vx} ${vy}`
    for (let k = 1; k <= count; k++) {
      const y = vy + (len / count) * k
      const x = vx + (drift * k) / count + Math.sin(k * 1.3) * 6
      stems += `L${n(x)} ${n(y)}`
      leaves += heart('hT', x, y, 0.72 - k * 0.03, 180 + (k % 2 ? -1 : 1) * 55)
    }
  }
  add(`<path d="${stems}" stroke="#2c4a2e" stroke-width="1.5" fill="none"/>`)
  add(leaves)
  let crown = ''
  for (const [x, y, sc, rot] of [[346, 704, 1.0, -55], [384, 704, 1.0, 50], [356, 700, 1.15, -25], [376, 700, 1.15, 22], [366, 698, 1.2, -2], [338, 712, 0.85, -80], [394, 712, 0.85, 80]]) crown += heart('hC', x, y, sc, rot)
  add(crown)
}

function ideasBox() {
  const x = 432
  const y = 724
  const w = 152
  add(`<polygon points="${pts([[x + 10, y + 74], [x + w + 70, y + 74], [x + w + 120, y + 96], [x + 40, y + 96]])}" fill="#120806" opacity="0.4" filter="url(#b6)"/>`)
  for (const [cx, cy, rot, fill] of [[x + 10, 690, -4, '#efe4cf'], [x + 34, 680, 3, '#f3d79e'], [x + 62, 686, -2, '#efe4cf'], [x + 88, 676, 5, '#c98a2e'], [x + 112, 688, -3, '#f6ead5']]) {
    add(`<g transform="rotate(${rot} ${cx + 22} ${cy + 30})"><rect x="${cx}" y="${cy}" width="44" height="56" rx="1.5" fill="${fill}"/><rect x="${cx}" y="${cy}" width="44" height="56" rx="1.5" fill="none" stroke="#000" stroke-opacity="0.12"/></g>`)
  }
  add(`<rect x="${x + 96}" y="671" width="16" height="10" rx="2" fill="#c98a2e"/>`)
  // one card lifted out of the box: a lightbulb doodle
  const bx = x + 70
  const by = 652
  add(`<g transform="rotate(-5 ${bx} ${by + 20})">
    <rect x="${bx - 26}" y="${by - 30}" width="56" height="84" fill="#1a0c06" opacity="0.3" filter="url(#b3)" transform="translate(3 3)"/>
    <rect x="${bx - 28}" y="${by - 30}" width="56" height="84" rx="1.5" fill="#fbf3e2"/>
    <rect x="${bx - 28}" y="${by - 30}" width="56" height="84" rx="1.5" fill="none" stroke="#b8a684" stroke-width="0.8"/>
    <circle cx="${bx}" cy="${by - 4}" r="9.5" fill="#fff0c0" stroke="#c98a2e" stroke-width="2"/>
    <path d="M${bx - 4} ${by + 5}v5h8v-5M${bx - 3} ${by + 13}h6M${bx - 3} ${by - 6}l3 4 3-4" stroke="#c98a2e" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${bx - 16} ${by - 6}h-5M${bx + 16} ${by - 6}h5M${bx} ${by - 18}v-5M${bx - 11} ${by - 16}l-4-4M${bx + 11} ${by - 16}l4-4" stroke="#c98a2e" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M${bx - 18} ${by + 22}h30M${bx - 18} ${by + 29}h22" stroke="#a8977f" stroke-width="2.2" stroke-linecap="round" opacity="0.7"/>
  </g>`)
  // box body
  add(`<polygon points="${pts([[x + 4, y], [x + w - 4, y], [x + w, y + 10], [x, y + 10]])}" fill="#3a2214"/>`)
  add(`<rect x="${x}" y="${y + 10}" width="${w}" height="64" rx="3" fill="#8a5632"/>`)
  add(`<rect x="${x}" y="${y + 10}" width="${w}" height="64" rx="3" fill="url(#deskTop)" opacity="0.15"/>`)
  add(`<rect x="${x + w}" y="${y + 10}" width="8" height="64" fill="#5a3420"/>`)
  add(`<rect x="${x}" y="${y + 10}" width="${w}" height="2" fill="${ph('#ffd08a', '#fff2dc', '#b8c4ee')}" opacity="${ph(0.8, 0.6, 0.45)}"/>`)
  add(`<rect x="${x}" y="${y + 10}" width="2" height="64" fill="${RIM}" opacity="${rim(0.5)}"/>`)
  add(`<rect x="${x + w / 2 - 22}" y="${y + 30}" width="44" height="22" rx="2" fill="#c9a060"/>`)
  add(`<rect x="${x + w / 2 - 18}" y="${y + 34}" width="36" height="14" rx="1" fill="#f3e2b8"/>`)
  add(`<rect x="${x + w / 2 - 12}" y="${y + 40}" width="24" height="2.4" rx="1.2" fill="#c98a2e"/>`)
  add(`<rect x="${x + 8}" y="${y + 66}" width="${w - 16}" height="4" rx="2" fill="#2a170e" opacity="0.35"/>`)

  // jar of folded notes with fairy lights inside
  const jx = 604
  const jy = 694
  const jar = `M${jx} ${jy + 14} Q${jx} ${jy + 8} ${jx + 6} ${jy + 8} L${jx + 58} ${jy + 8} Q${jx + 64} ${jy + 8} ${jx + 64} ${jy + 14} L${jx + 64} ${jy + 96} Q${jx + 64} ${jy + 104} ${jx + 56} ${jy + 104} L${jx + 8} ${jy + 104} Q${jx} ${jy + 104} ${jx} ${jy + 96} Z`
  if (LAMP_ON) glow(`<ellipse cx="${jx + 32}" cy="${jy + 58}" rx="64" ry="66" fill="url(#jarGlow)"/>`)
  add(`<path d="${jar}" fill="#ffe9c0" opacity="0.22"/>`)
  for (const [nx, ny, rot, fill] of [[jx + 8, jy + 70, 20, '#f3d79e'], [jx + 30, jy + 74, -15, '#efe4cf'], [jx + 18, jy + 54, 35, '#c98a2e'], [jx + 40, jy + 52, -25, '#f6ead5'], [jx + 10, jy + 36, -10, '#e7b98a'], [jx + 34, jy + 32, 18, '#f3d79e'], [jx + 22, jy + 86, 5, '#efe4cf'], [jx + 44, jy + 84, 30, '#d9a35a']]) {
    add(`<rect x="${nx}" y="${ny}" width="18" height="12" rx="1.5" fill="${fill}" transform="rotate(${rot} ${nx + 9} ${ny + 6})"/>`)
  }
  const fairy = [[jx + 12, jy + 92], [jx + 30, jy + 82], [jx + 50, jy + 70], [jx + 22, jy + 64], [jx + 44, jy + 46], [jx + 16, jy + 40], [jx + 36, jy + 26], [jx + 52, jy + 30]]
  add(`<path d="M${fairy.map(([a, b]) => `${a} ${b}`).join(' L')}" stroke="#6a5a40" stroke-width="0.7" fill="none" stroke-linejoin="round" opacity="0.7"/>`)
  const dots = fairy.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.7"/>`).join('')
  if (LAMP_ON) {
    glow(`<g fill="#ffc86a" opacity="0.65" filter="url(#b3)">${dots}</g>`)
    glow(`<g fill="#fff4d0">${dots}</g>`)
  } else add(`<g fill="#e9dcc0" opacity="0.8">${dots}</g>`)
  add(`<path d="${jar}" fill="none" stroke="#fff3d8" stroke-opacity="0.45" stroke-width="2"/>`)
  add(`<rect x="${jx + 6}" y="${jy + 18}" width="5" height="72" rx="2.5" fill="#ffffff" opacity="0.32"/>`)
  add(`<rect x="${jx + 50}" y="${jy + 22}" width="3" height="50" rx="1.5" fill="#ffffff" opacity="0.18"/>`)
  add(`<rect x="${jx + 4}" y="${jy - 6}" width="56" height="16" rx="3" fill="#c98a2e"/>`)
  add(`<rect x="${jx + 4}" y="${jy - 6}" width="56" height="3" rx="1.5" fill="${ph('#ffd08a', '#fff0d0', '#c8c0d8')}" opacity="0.7"/>`)
  add(`<rect x="${jx + 4}" y="${jy + 4}" width="56" height="3" fill="#7a4e14" opacity="0.6"/>`)
}

// tasks: a spiral to-do pad on a blue hard cover
const PAD = { back: 734, front: 808, bl: 728, br: 940, fl: 712, fr: 954 }
function notebook() {
  const { back, front, bl, br, fl, fr } = PAD
  add(`<polygon points="${pts([[fl - 4, front + 4], [fr + 12, front + 4], [fr + 26, front + 14], [fl + 10, front + 14]])}" fill="#0c0503" opacity="0.6" filter="url(#b1)"/>`)
  add(`<polygon points="${pts([[fl + 6, front + 2], [fr + 30, front + 2], [fr + 54, front + 18], [fl + 30, front + 18]])}" fill="#120806" opacity="0.35" filter="url(#b6)"/>`)
  // blue cover: shows ~7 px below and right of the page
  add(`<polygon points="${pts([[bl - 3, back - 4], [br + 7, back - 4], [fr + 9, front + 7], [fl - 4, front + 7]])}" fill="#3d64a0"/>`)
  add(`<polygon points="${pts([[fl - 4, front + 5], [fr + 9, front + 5], [fr + 9, front + 7], [fl - 4, front + 7]])}" fill="#26406c"/>`)
  add(`<polygon points="${pts([[bl, back], [br, back], [fr, front], [fl, front]])}" fill="url(#paper)"/>`)
  add(`<polygon points="${pts([[fl, front - 1], [fr, front - 1], [fr, front], [fl, front]])}" fill="#b8a888"/>`)
  let sp = ''
  for (let x = bl + 10; x < br - 4; x += 11) sp += `M${x} ${back - 6}h3.4v11h-3.4z`
  add(`<path d="${sp}" fill="#3a3436"/>`)
  ;[748, 763, 778, 793].forEach((ry, k) => {
    const t = (ry - back) / (front - back)
    const left = bl + (fl - bl) * t + 16
    const right = br + (fr - br) * t - 18
    const bs = 8 + t * 2
    add(`<rect x="${n(left)}" y="${n(ry - bs / 2)}" width="${n(bs)}" height="${n(bs)}" rx="1.5" fill="none" stroke="#4a78b8" stroke-width="1.8"/>`)
    if (k < 2) add(`<path d="M${n(left + 1.5)} ${n(ry)} l${n(bs * 0.35)} ${n(bs * 0.35)} l${n(bs * 0.65)} ${n(-bs * 0.8)}" stroke="#3a68a8" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`)
    const len = (right - left - bs - 10) * [0.8, 0.62, 0.9, 0.5][k]
    add(`<rect x="${n(left + bs + 8)}" y="${n(ry - 1.4)}" width="${n(len)}" height="2.8" rx="1.4" fill="${k < 2 ? '#a2968a' : '#6a625c'}" opacity="${k < 2 ? 0.6 : 0.8}"/>`)
    if (k < 2) add(`<rect x="${n(left + bs + 6)}" y="${n(ry - 0.6)}" width="${n(len + 4)}" height="1.3" fill="#4a78b8" opacity="0.75"/>`)
  })
  add(`<g transform="rotate(-18 910 790)"><rect x="866" y="786" width="96" height="7" rx="3.5" fill="#4a78b8"/><rect x="866" y="786" width="96" height="2" rx="1" fill="#9cc0f0" opacity="0.6"/><polygon points="962,786 976,789.5 962,793" fill="#d9c9a8"/><rect x="884" y="784" width="22" height="3" rx="1.5" fill="#c9a060"/></g>`)
}

function mug() {
  const x = 994
  const y = 708
  add(`<ellipse cx="${x + 34}" cy="${y + 64}" rx="34" ry="7" fill="#0c0605" opacity="0.5" filter="url(#b3)"/>`)
  add(`<path d="M${x + 44} ${y + 18} q20 0 20 18 q0 16 -20 16" stroke="#d9cbb2" stroke-width="7" fill="none"/>`)
  add(`<path d="M${x} ${y + 6} L${x} ${y + 54} Q${x} ${y + 62} ${x + 8} ${y + 62} L${x + 38} ${y + 62} Q${x + 46} ${y + 62} ${x + 46} ${y + 54} L${x + 46} ${y + 6} Z" fill="#e6d9c2"/>`)
  add(`<path d="M${x + 30} ${y + 6} L${x + 46} ${y + 6} L${x + 46} ${y + 54} Q${x + 46} ${y + 62} ${x + 38} ${y + 62} L${x + 30} ${y + 62} Z" fill="#9c8e7a" opacity="0.45"/>`)
  add(`<rect x="${x}" y="${y + 24}" width="46" height="7" fill="#3f8c8a" opacity="0.85"/>`)
  add(`<ellipse cx="${x + 23}" cy="${y + 6}" rx="23" ry="5" fill="#f2e8d6"/>`)
  add(`<ellipse cx="${x + 23}" cy="${y + 7}" rx="19" ry="3.6" fill="#4a2a18"/>`)
  add(`<rect x="${x + 2}" y="${y + 10}" width="3" height="44" rx="1.5" fill="${ph('#fff4dc', '#ffffff', '#c8d4f6')}" opacity="0.6"/>`)
  add(`<g stroke="#fff3dc" stroke-width="3" fill="none" stroke-linecap="round" opacity="${ph(0.28, 0.2, 0.18)}" filter="url(#b1)"><path d="M${x + 16} ${y - 2} q-8 -14 2 -26 q8 -10 -2 -24"/><path d="M${x + 30} ${y - 4} q8 -12 -1 -22 q-7 -9 2 -18"/></g>`)
}

function monitor() {
  add(`<ellipse cx="1250" cy="736" rx="210" ry="22" fill="#7f9cf0" opacity="${ph(0.1, 0.04, 0.16)}" filter="url(#b6)"/>`)
  add(`<ellipse cx="1258" cy="722" rx="80" ry="9" fill="#0c0605" opacity="0.55" filter="url(#b3)"/>`)
  // stand
  add(`<path d="M1236 640 L1264 640 L1268 712 L1232 712 Z" fill="url(#steel)"/>`)
  add(`<ellipse cx="1250" cy="716" rx="66" ry="10" fill="#8a7f78"/>`)
  add(`<ellipse cx="1250" cy="714" rx="64" ry="8" fill="#b1a59c"/>`)
  add(`<path d="M1190 713 Q1220 708 1250 707" stroke="${RIM}" stroke-width="1.5" fill="none" opacity="${rim(0.6)}"/>`)
  // bezel and screen: one even dark navy field for the live clock
  add(`<rect x="${MON.x}" y="${MON.y}" width="${MON.w}" height="${MON.h}" rx="8" fill="#19151a"/>`)
  add(`<rect x="${MON.x}" y="${MON.y}" width="${MON.w}" height="${MON.h}" rx="8" fill="none" stroke="#4e4248" stroke-width="1.2"/>`)
  add(`<rect x="${MON.x + 0.6}" y="${MON.y + 6}" width="1.6" height="${MON.h - 12}" rx="0.8" fill="${RIM}" opacity="${rim(0.45)}"/>`)
  add(`<rect x="${MON.x + 6}" y="${MON.y + 0.6}" width="${MON.w - 12}" height="1.2" fill="#8a7a80" opacity="0.35"/>`)
  add(`<rect x="${SCR.x}" y="${SCR.y}" width="${SCR.w}" height="${SCR.h}" rx="2" fill="url(#screen)"/>`)
  add(`<rect x="${SCR.x}" y="${SCR.y}" width="${SCR.w}" height="${SCR.h}" rx="2" fill="url(#screenGlow)"/>`)
  add(`<g clip-path="url(#scrClip)"><polygon points="${pts([[SCR.x + 150, SCR.y - 10], [SCR.x + 230, SCR.y - 10], [SCR.x + 140, SCR.y + SCR.h + 10], [SCR.x + 60, SCR.y + SCR.h + 10]])}" fill="#ffffff" opacity="0.04" filter="url(#b6)"/></g>`)
  glow(`<circle cx="${MON.x + MON.w / 2}" cy="${MON.y + MON.h - 6}" r="1.6" fill="#ffd08a" opacity="0.8"/>`)
  add(`<circle cx="${MON.x + MON.w / 2}" cy="${MON.y + 6}" r="2" fill="#2e2a30"/><circle cx="${MON.x + MON.w / 2 - 0.6}" cy="${MON.y + 5.4}" r="0.7" fill="#7a8ab0"/>`)
}

function keyboard() {
  add(`<polygon points="1112,742 1440,742 1452,796 1100,796" fill="#3b2e2a"/>`)
  add(`<polygon points="1112,742 1440,742 1452,796 1100,796" fill="url(#matSpill)"/>`)
  add(`<polygon points="1100,796 1452,796 1452,799 1100,799" fill="#1c1412"/>`)
  add(`<polygon points="1112,742 1440,742 1441,745 1111,745" fill="#6a5a50" opacity="0.6"/>`)
  add(`<polygon points="${pts([[1150, 750], [1352, 750], [1360, 780], [1142, 780]])}" fill="#1d1a1c"/>`)
  add(`<polygon points="${pts([[1142, 780], [1360, 780], [1360, 785], [1142, 785]])}" fill="#0e0c0d"/>`)
  let keys = ''
  for (let rr = 0; rr < 4; rr++) {
    const y = 754 + rr * 6.5
    const t = rr / 4
    const l = 1148 - t * 6 + 4
    const rgt = 1354 + t * 6 - 4
    for (let x = l; x < rgt - 8; x += 11.5) keys += `M${n(x)} ${n(y)}h9v4.6h-9z`
  }
  add(`<path d="${keys}" fill="#3a3436"/>`)
  add(`<rect x="1148" y="750" width="200" height="1.2" fill="${ph('#ffc890', '#ffffff', '#9fb4f0')}" opacity="0.5"/>`)
  add(`<ellipse cx="1404" cy="768" rx="15" ry="9" fill="#1d1a1c"/><ellipse cx="1400" cy="765" rx="8" ry="3" fill="#5a5052" opacity="0.6"/>`)
}

function books() {
  add(`<ellipse cx="1530" cy="738" rx="90" ry="8" fill="#0c0605" opacity="0.45" filter="url(#b3)"/>`)
  for (const [x, y, w, h, c, pages] of [[1446, 710, 146, 24, '#2f5f5c', '#e6d6b8'], [1458, 688, 126, 22, '#9b4a3a', '#efe0c4'], [1452, 670, 120, 18, '#d4bf96', '#f3e8d0']]) {
    add(`<polygon points="${pts([[x + 6, y - 8], [x + w - 4, y - 8], [x + w, y], [x, y]])}" fill="${pages}"/>`)
    add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${c}"/>`)
    add(`<rect x="${x + 14}" y="${y + h / 2 - 2}" width="${w * 0.3}" height="4" rx="2" fill="#e8c890" opacity="0.5"/>`)
    add(`<rect x="${x}" y="${y}" width="${w}" height="1.5" fill="#ffd8a0" opacity="0.5"/>`)
  }
  add(`<path d="M1490 640 L1530 640 L1526 662 L1494 662 Z" fill="#cdbca4"/><rect x="1488" y="636" width="44" height="6" rx="2" fill="#e0d2bc"/>`)
  let ros = ''
  for (let k = 0; k < 9; k++) ros += `<ellipse cx="1510" cy="628" rx="5" ry="15" transform="rotate(${-160 + k * 18 + 90} 1510 636)"/>`
  add(`<g fill="#6e9a70">${ros}</g><ellipse cx="1510" cy="630" rx="7" ry="6" fill="#9cc79a"/>`)
}

function lamp() {
  if (LAMP_ON) {
    add(`<polygon points="1588,561 1651,595 1720,790 1430,790" fill="url(#lampCone)" filter="url(#b6)"/>`)
    add(`<ellipse cx="1575" cy="772" rx="170" ry="34" fill="url(#lampPool)"/>`)
  }
  add(`<ellipse cx="1690" cy="770" rx="44" ry="10" fill="#0c0605" opacity="0.5" filter="url(#b3)"/>`)
  add(`<path d="M1650 766 Q1690 738 1730 766 Z" fill="#2c4440"/>`)
  add(`<path d="M1652 764 Q1668 750 1686 747" stroke="${LAMP_ON ? '#e8b070' : RIM}" stroke-width="2" fill="none" opacity="${LAMP_ON ? 0.7 : rim(0.7)}"/>`)
  add(`<ellipse cx="1690" cy="767" rx="41" ry="6" fill="#1f2f2c"/>`)
  add(`<line x1="1690" y1="750" x2="1742" y2="604" stroke="#2f4b45" stroke-width="7" stroke-linecap="round"/>`)
  add(`<line x1="1700" y1="742" x2="1748" y2="612" stroke="#a8a098" stroke-width="1.2" stroke-dasharray="2 2"/>`)
  add(`<line x1="1742" y1="604" x2="1648" y2="532" stroke="#2f4b45" stroke-width="6" stroke-linecap="round"/>`)
  add(`<line x1="1688" y1="748" x2="1739" y2="606" stroke="${RIM}" stroke-width="1.5" opacity="${rim(0.5)}"/>`)
  add(`<circle cx="1742" cy="604" r="7" fill="#c79a5a"/><circle cx="1740" cy="602" r="2.4" fill="#f5d9a0"/>`)
  add(`<circle cx="1690" cy="750" r="6" fill="#c79a5a"/>`)
  add(`<g transform="translate(1628 562) rotate(28)">
    <path d="M-9 -34 L9 -34 L36 18 Q0 30 -36 18 Z" fill="#2f4b45"/>
    <path d="M-9 -34 L-4 -34 L-30 16 L-36 18 Z" fill="${RIM}" opacity="${rim(0.55)}"/>
    <ellipse cx="0" cy="19" rx="36" ry="9" fill="${LAMP_ON ? '#ffe7b0' : '#c9bca2'}"/>
    <ellipse cx="0" cy="18" rx="16" ry="5" fill="${LAMP_ON ? '#fffaf0' : '#e6dcc8'}"/>
    <rect x="-10" y="-40" width="20" height="8" rx="3" fill="#c79a5a"/>
  </g>`)
  add(`<circle cx="1648" cy="532" r="6" fill="#c79a5a"/>`)
  if (LAMP_ON) {
    glow(`<g transform="translate(-60 0)"><g transform="translate(1628 562) rotate(28)"><ellipse cx="0" cy="19" rx="36" ry="9" fill="#ffe7b0"/><ellipse cx="0" cy="18" rx="16" ry="5" fill="#fffaf0"/></g><circle cx="1618" cy="580" r="${ph(54, 0, 62)}" fill="url(#bulb)"/></g>`)
  }
}

function cat() {
  const g = '#c47a42'
  add(`<ellipse cx="1820" cy="806" rx="78" ry="10" fill="#0c0605" opacity="0.5" filter="url(#b3)"/>`)
  add(`<path d="M1760 800 Q1752 760 1800 750 Q1860 742 1880 776 Q1890 800 1860 804 Z" fill="${g}"/>`)
  add(`<path d="M1880 790 Q1900 806 1860 810 Q1800 814 1772 806" stroke="${g}" stroke-width="11" fill="none" stroke-linecap="round"/>`)
  add(`<g stroke="#9a5530" stroke-width="3.2" fill="none" stroke-linecap="round" opacity="0.8"><path d="M1812 752 q6 12 2 24"/><path d="M1832 752 q6 12 2 24"/><path d="M1852 758 q5 10 1 20"/></g>`)
  add(`<circle cx="1772" cy="782" r="22" fill="${g}"/>`)
  add(`<polygon points="1756,770 1754,748 1770,763" fill="${g}"/><polygon points="1776,762 1790,746 1792,768" fill="${g}"/>`)
  add(`<polygon points="1758,766 1757,754 1766,763" fill="#e8a080"/>`)
  add(`<path d="M1762 786 q4 3 8 0 M1778 786 q4 3 8 0" stroke="#5a3018" stroke-width="1.6" fill="none" stroke-linecap="round"/>`)
  add(`<path d="M1754 776 Q1760 756 1786 752 Q1806 748 1820 752" stroke="${CAT_RIM}" stroke-width="2.4" fill="none" opacity="${ph(0.7, 0.4, 0.75)}" stroke-linecap="round"/>`)
  add(`<ellipse cx="1772" cy="796" rx="12" ry="6" fill="#efd2b0"/>`)
}

function fiddleLeaf() {
  // foreground fig in a dark glazed pot, framing the bookshelf
  add(`<ellipse cx="128" cy="1074" rx="110" ry="12" fill="#050202" opacity="0.5" filter="url(#b6)"/>`)
  add(`<path d="M40 966 L214 966 L200 1080 L54 1080 Z" fill="url(#glazeG)"/>`)
  add(`<path d="M44 1004 L210 1004 L208 1012 L46 1012 Z" fill="#0a0605" opacity="0.5"/><path d="M60 970 q4 18 0 30 q-3 8 2 14 M92 970 q3 12 -1 22 M150 970 q4 16 0 26" stroke="#4a3a2e" stroke-width="2.4" fill="none" stroke-linecap="round" opacity="0.35"/>`)
  add(`<rect x="34" y="956" width="186" height="14" rx="4" fill="#2c211b"/>`)
  add(`<ellipse cx="127" cy="960" rx="84" ry="4.5" fill="#100a08"/>`)
  add(`<rect x="34" y="956" width="186" height="2" rx="1" fill="${RIM}" opacity="${rim(0.4)}"/>`)
  add(`<path d="M196 972 L188 1076" stroke="${RIM}" stroke-width="3" opacity="${rim(0.22)}" stroke-linecap="round"/>`)
  const leaf = (len, wd) => `M0 0C${n(wd * 0.5)} ${n(-len * 0.15)} ${n(wd * 0.75)} ${n(-len * 0.7)} 0 ${n(-len)}C${n(-wd * 0.75)} ${n(-len * 0.7)} ${n(-wd * 0.5)} ${n(-len * 0.15)} 0 0Z`
  const half = (len, wd) => `M0 0C${n(wd * 0.5)} ${n(-len * 0.15)} ${n(wd * 0.75)} ${n(-len * 0.7)} 0 ${n(-len)}Z`
  const edge = (len, wd) => `M0 0C${n(wd * 0.5)} ${n(-len * 0.15)} ${n(wd * 0.75)} ${n(-len * 0.7)} 0 ${n(-len)}`
  const leaves = [
    [128, 960, 104, 58, -38], [70, 952, 92, 52, -78], [150, 918, 118, 64, 28], [118, 880, 112, 62, -52],
    [176, 846, 116, 64, 54], [140, 812, 128, 70, -14], [214, 784, 104, 58, 82], [180, 752, 120, 66, 30],
    [134, 726, 112, 62, -34], [196, 690, 110, 60, 52], [152, 660, 116, 64, 4], [118, 640, 92, 52, -46],
    [186, 618, 96, 54, 28], [158, 592, 78, 44, -6],
  ]
  add(`<path d="M128 960 C132 880 150 760 156 600 M138 910 C160 880 172 856 176 846 M146 820 C176 800 200 790 214 784 M150 740 C170 720 186 700 196 690 M154 690 C140 668 126 650 118 640" stroke="#3a2a1c" stroke-width="5" fill="none" stroke-linecap="round"/>`)
  let s = ''
  for (const [x, y, len, wd, rot] of leaves) {
    s += `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="${leaf(len, wd)}" fill="#1b2e22"/><path d="${half(len, wd)}" fill="#30533a"/><path d="${edge(len, wd)}" stroke="${RIM}" stroke-width="1.8" fill="none" opacity="${rim(0.42)}"/><path d="M0 -4V${n(-len * 0.92)}" stroke="#7a9a62" stroke-width="1.4" opacity="0.45"/></g>`
  }
  add(s)
}

// ---- atmosphere ---------------------------------------------------------
function beams() {
  if (!DUSK) {
    // keep the random stream identical for whatever follows
    for (let m = 0; m < 60; m++) (rnd(), rnd(), rnd(), rnd())
    return
  }
  const k = 1.75
  const far = ([x, y]) => [SUN.x + (x - SUN.x) * k, SUN.y + (y - SUN.y) * k]
  let b = ''
  for (let row = 3; row < ROWS; row++) {
    for (let c = 0; c < COLS; c++) {
      if (c === 0) continue // these would run sideways across the wall
      const x1 = GL.x + c * PW + 3
      const x2 = GL.x + (c + 1) * PW - 3
      const y1 = GL.y + row * PH + 3
      const y2 = GL.y + (row + 1) * PH - 3
      const corners = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]
      b += `<polygon points="${pts(hull([...corners, ...corners.map(far)]))}"/>`
    }
  }
  add(`<g mask="url(#outsideGlass)"><g fill="url(#rays)" filter="url(#b6)">${b}</g></g>`)
  let motes = ''
  for (let m = 0; m < 60; m++) {
    const a = r(-0.35, 1.25)
    const d = r(300, 560)
    const x = SUN.x + Math.cos(a) * d * 1.25
    const y = SUN.y + Math.sin(a) * d
    const rr = r(0.8, 2)
    const op = r(0.25, 0.7)
    if (x > GL.x - 20 && x < GX2 + 20 && y < GY2 + 20) continue
    if (x > MON.x - 10 && x < MON.x + MON.w + 10 && y > MON.y - 10 && y < MON.y + MON.h + 10) continue
    motes += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(rr)}" opacity="${o2(op)}"/>`
  }
  add(`<g fill="#ffe6b0">${motes}</g>`)
}

function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower = []
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop()
    lower.push(q)
  }
  const upper = []
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop()
    upper.push(q)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

function nightShade() {
  if (!NIGHT) return
  add(`<rect width="1920" height="1080" fill="#5a64a6" style="mix-blend-mode:multiply" mask="url(#nightMask)"/>`)
  // the papers on the right wall sit far from the lamp: only a little moonlight
  // reaches them, so they settle to blue-grey and the lamp and screen stay brightest
  const { x: bx, y: by, w: bw, h: bh } = BOARD
  const { x: cx, y: cy, w: cw, h: ch } = CAL
  const { x: hx, y: hy, w: hw, h: hh } = HAB
  add(`<g fill="#9a9cae" style="mix-blend-mode:multiply"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="4"/><circle cx="${CLOCK.x}" cy="${CLOCK.y}" r="71"/><rect x="${cx}" y="${cy - 7}" width="${cw + 2}" height="${ch + 10}" rx="2"/></g>`)
  add(`<rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="6" fill="#a2a4b4" style="mix-blend-mode:multiply"/>`)
  const { back, front, bl, br, fl, fr } = PAD
  add(`<polygon points="${pts([[bl, back], [br, back], [fr, front], [fl, front]])}" fill="#bcbccb" style="mix-blend-mode:multiply"/>`)
}

function finish() {
  add(`<rect width="1920" height="1080" fill="url(#grade)"/>`)
  add(`<rect width="1920" height="1080" fill="url(#vignette)"/>`)
  add(`<rect width="1920" height="1080" fill="url(#grain)" opacity="${ph(0.12, 0.1, 0.13)}"/>`)
}

// ---- compose --------------------------------------------------------------
wall()
bookshelf()
windowArt()
quoteFrame()
pinboard()
clock()
calendar()
habits()
stringLights()
hangingPlant()
underDesk()
desk()
sunPatches()
apron()
pothos()
ideasBox()
notebook()
mug()
monitor()
keyboard()
add('<g transform="translate(-12 0)">')
books()
add('</g><g transform="translate(-60 0)">')
lamp()
add('</g><g transform="translate(-84 0) translate(1772 790) scale(0.9) translate(-1772 -790)">')
cat()
add('</g>')
beams()
fiddleLeaf()
nightShade()
out.push(...lit)
finish()

const body = (defs() + out.join('')).replace(/>\s+</g, '><').replace(/\s*\n\s*/g, ' ')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice">${body}</svg>\n`
writeFileSync(OUT, svg)
console.log(`wrote ${OUT} (${(svg.length / 1024).toFixed(1)} KB)`)
