import {
  AdditiveBlending,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  GLSL3,
  ImageBitmapLoader,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  Points,
  RawShaderMaterial,
  Raycaster,
  RedFormat,
  SRGBColorSpace,
  Scene,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
  type IUniform,
  type Material,
  type Object3D,
  type Ray,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { DayPhase } from '@/core/theme/daylight'
import { createCameraRig, type FaceCorners } from './cameraRig'
import { catPose, PET_SECONDS } from './cat'
import { createFrameLoop } from './frameLoop'
import { createWindowView, type SceneryKind, type WindowFrame } from './windowView'
import { createDrawnTextures } from './drawnTextures'
import { createLampSwitches } from './lamps'
import type { SceneHandle } from './sceneHandle'
import { createThings, type ThingRule } from './things'

/**
 * A preset room in three dimensions: the Study Loft, the Pine Cabin, the
 * Seaside Studio — one scene, whichever folder it is pointed at. A room's
 * model and its light come from Blender (scripts/room3d/build.py): every
 * surface starts with its own colour or drawn texture multiplied by a
 * lightmap baked for the hour — so it looks path-traced and costs a
 * textured quad. On top, a few live things: the clock's hands, dust in
 * the window's light, steam, leaves in a draught, lamps and flames, the
 * sky and the weather outside. What a room has of those, where, and how
 * it looks at each hour is in its room.json; nothing here knows a room
 * by name.
 *
 * Every module has a face in the model — the flat sheet or screen its
 * object shows it on (`faces` in room.json). Opening a module, the camera
 * goes up to its face and stops square in front of it (cameraRig.ts): the
 * page then lays the module on it (RoomScene). The objects themselves are
 * what the pointer is on (`objectAt`) — and so is whatever else does
 * something when it is clicked: the cat looks up when it is petted, the
 * pens go round their cup (things.ts), the lamps go on and off — each
 * one's light baked by itself, and added while it is on.
 *
 * Framework-free on purpose: RoomScene.tsx is the only React here.
 */

const ASPECT = 16 / 9
const PHASES: DayPhase[] = ['day', 'dusk', 'night']

type Point = [number, number, number]

/** A room, as scripts/room3d/build.py describes it (room.json). */
interface Manifest {
  camera: { position: Point; target: Point; hfov: number }
  /** Each module's face (cameraRig.ts). */
  faces?: Record<string, FaceCorners>
  light: Partial<Record<DayPhase, { A: number; B: number }>>
  /** What its window looks out on (windowView.ts): the city, unless it says. */
  scenery?: SceneryKind
  /** Its own look at an hour, where that is not LOOK's. */
  look?: Partial<Record<DayPhase, Partial<PhaseLook>>>
  /** The places of what is alive in it: only the window is in every room. */
  fx: {
    window: WindowFrame
    screen?: WindowFrame
    /** A string of lights. */
    bulbs?: Point[]
    lamp?: { pos: Point; dir: Point }
    candle?: Point
    steam?: Point
    picture_light?: Point
    /** Any other lamp or fire: where its glow hangs, how large (m) and strong, its colour — and, a flame, its flicker; whose it is, if a lamp's. */
    glows?: { pos: Point; size: number; strength: number; colour: string; flame?: boolean; lamp?: string }[]
  }
  /** What answers a click besides the modules' objects and the cat (things.ts). */
  things?: Record<string, ThingRule>
  /**
   * The lamps that can be turned on and off: how bright each is at an
   * hour, what of it glows — and, baked by itself, the light it gives:
   * its colour, and what white stands for in each atlas's grey picture.
   */
  lamps?: Record<string, { hours: Record<DayPhase, number>; nodes: string[]; colour?: Point; light?: { A: number; B: number } }>
}

/** What changes with the hour besides the baked light. */
interface PhaseLook {
  exposure: number
  /** Practical lights: the lamp, the string, the candle, the picture light. */
  lamps: number
  screen: number
  /** The clock's hands are not in the bake: lit by hand. */
  hands: number
  /** The least light a sheet that is read has: after dark the lamps leave some too dim for what is written on them. */
  sheets: number
  dust: [string, number]
  glass: number
  /** The haze of light in front of the window, and of the screen. */
  bloom: [string, number]
  screenBloom: number
}

const LOOK: Record<DayPhase, PhaseLook> = {
  day: { exposure: 1.0, lamps: 0, screen: 0.85, hands: 0.9, sheets: 0, dust: ['#fff4dc', 0.5], glass: 0.1, bloom: ['#fff1d8', 0.2], screenBloom: 0.04 },
  dusk: { exposure: 1.3, lamps: 1, screen: 1.0, hands: 0.55, sheets: 0.15, dust: ['#ffc890', 0.75], glass: 0.07, bloom: ['#ff9e5e', 0.3], screenBloom: 0.1 },
  night: { exposure: 1.9, lamps: 1, screen: 1.1, hands: 0.3, sheets: 0.115, dust: ['#aab8ff', 0.22], glass: 0.05, bloom: ['#7088e8', 0.1], screenBloom: 0.17 },
}

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
in vec2 uv1;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
uniform vec2 uUvScale;
uniform float uTime;
uniform float uSway;
uniform float uRustle;
out vec2 vUv;
out vec2 vUv1;
#ifdef POLISHED
in vec3 normal;
out vec3 vNormal, vEye;
#endif
void main() {
  vUv = uv * uUvScale;
  vUv1 = uv1;
  vec4 world = modelMatrix * vec4(position, 1.0);
#ifdef POLISHED
  vNormal = mat3(viewMatrix * modelMatrix) * normal;
  vEye = -(viewMatrix * world).xyz;
#endif
#ifdef SWAY
  // Leaves: uv.x says how far along the leaf, uv.y is the leaf's own beat.
  float reach = uv.x * uSway;
  float beat = uv.y * 6.2831 + world.x * 2.0;
  world.x += sin(uTime * 1.1 + beat) * 0.011 * reach;
  world.y += sin(uTime * 0.83 + beat * 1.3) * 0.006 * reach;
  world.z += cos(uTime * 0.7 + beat) * 0.008 * reach;
  // Brushed: shaken quickly, and dying down.
  world.x += sin(uTime * 13.0 + beat * 2.0) * 0.03 * reach * uRustle;
  world.y += sin(uTime * 17.0 + beat * 3.0) * 0.016 * reach * uRustle;
#endif
  gl_Position = projectionMatrix * viewMatrix * world;
}`

const FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv;
in vec2 vUv1;
#ifdef POLISHED
in vec3 vNormal, vEye;
uniform float uGloss;
#endif
uniform vec3 uColor;
uniform float uEmissive;
uniform sampler2D uMap;
uniform sampler2D uLightA;
uniform sampler2D uLightB;
uniform float uScaleA, uScaleB, uMix, uLit, uBoost, uExposure, uOpacity, uSheet;
#ifdef LAMPS
// Each lamp's own light, in grey, and the colour and strength it is at now.
uniform sampler2D uLamp0, uLamp1, uLamp2;
uniform vec3 uLampLight[3];
#endif
out vec4 outColor;
// A filmic curve that keeps colour in the lights (Narkowicz's ACES fit, eased).
vec3 tonemap(vec3 x) {
  vec3 a = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  return clamp(mix(a, x / (x + 0.6), 0.35), 0.0, 1.0);
}
void main() {
  vec3 albedo = uColor;
#ifdef USE_MAP
  albedo *= texture(uMap, vUv).rgb;
#endif
  vec3 light = mix(texture(uLightA, vUv1).rgb * uScaleA, texture(uLightB, vUv1).rgb * uScaleB, uMix);
#ifdef LAMPS
  vec3 lamps = pow(vec3(texture(uLamp0, vUv1).r, texture(uLamp1, vUv1).r, texture(uLamp2, vUv1).r), vec3(2.2));
  light += uLampLight[0] * lamps.x + uLampLight[1] * lamps.y + uLampLight[2] * lamps.z;
#endif
  vec3 least = uSheet * vec3(1.0, 0.86, 0.68);
  light = sqrt(light * light + least * least);
  vec3 c = albedo * (light * uLit + uEmissive) * uBoost;
#ifdef POLISHED
  // A broad window reflection on curved trim. Scale by the existing light so the glint
  // fades with its lamp. No environment map, extra light pass or render target.
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(vEye);
  vec3 r = reflect(-eye, n);
  float glint = pow(max(0.0, dot(r, vec3(-0.512, 0.615, 0.599))), 12.0);
  float edge = pow(1.0 - min(abs(dot(n, eye)), 1.0), 3.0);
  c += uGloss * (0.065 + 0.86 * glint + 0.36 * edge) * sqrt(light) * mix(vec3(1.0), albedo, 0.4);
#endif
  c = tonemap(c * uExposure);
  c = pow(c, vec3(1.0 / 2.2));
  // A grain of noise hides the bands an 8-bit lightmap leaves in the dark.
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  outColor = vec4(c, uOpacity);
}`

const SPRITE_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec4 aLook;   // size (m), kind, seed, strength
in vec3 aColour;
in float aLamp;  // whose glow it is: the hour's own (0), or a lamp's (1, 2 …)
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime, uScale, uDust, uSteam;
uniform float uLamps[LAMP_COUNT];
uniform vec3 uDustColour;
out vec4 vColour;
void main() {
  vec3 p = position;
  float seed = aLook.z;
  float alpha = aLook.w;
  vec3 colour = aColour;
  float size = aLook.x;
  float lamp = uLamps[int(aLamp + 0.5)];
  if (aLook.y < 0.5) {
    // A lamp's glow: breathing a little, each to its own beat.
    alpha *= lamp * (0.86 + 0.14 * sin(uTime * (1.2 + seed * 2.0) + seed * 30.0));
  } else if (aLook.y < 1.5) {
    // Dust, adrift in the window's light.
    float t = uTime * 0.02 + seed * 17.0;
    p += vec3(sin(t * 3.1 + seed * 6.0) * 0.22, sin(t * 2.3 + seed * 11.0) * 0.16 - fract(t) * 0.5 + 0.25, cos(t * 2.7 + seed * 3.0) * 0.3);
    alpha *= uDust * (0.4 + 0.6 * sin(uTime * 0.4 + seed * 50.0)) * sin(fract(t) * 3.1416);
    colour = uDustColour;
  } else if (aLook.y < 2.5) {
    // Steam, rising off the coffee and thinning out.
    float life = fract(uTime * 0.11 + seed);
    p += vec3(sin(life * 5.0 + seed * 20.0) * 0.02 * life, life * 0.2, 0.0);
    size *= 0.5 + life * 1.3;
    alpha *= sin(life * 3.1416) * (0.6 + 0.4 * sin(seed * 90.0)) * (1.0 + uSteam * 3.5);
    size *= 1.0 + uSteam * 0.5;
  } else {
    // A flame: quick, small flickers.
    alpha *= lamp * (0.82 + 0.18 * sin(uTime * 9.0 + sin(uTime * 23.0) * 1.4));
    size *= 0.92 + 0.08 * sin(uTime * 13.0);
  }
  vColour = vec4(colour, alpha);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = size * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`

const SPRITE_FRAGMENT = /* glsl */ `
precision highp float;
in vec4 vColour;
uniform sampler2D uMap;
out vec4 outColor;
void main() {
  float a = texture(uMap, gl_PointCoord).a * vColour.a;
  outColor = vec4(vColour.rgb * a, a);
}`

const PANE_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

// The window's glass: almost nothing, until a reflection slides across it.
const PANE_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uShift, uStrength;
out vec4 outColor;
void main() {
  float band = vUv.x * 1.6 + vUv.y * 0.9 + uShift;
  float streak = smoothstep(0.0, 0.5, sin(band * 3.0) * 0.5 + 0.5) * 0.6 + smoothstep(0.92, 1.0, sin(band * 7.0 + 1.0)) * 0.4;
  float a = (0.25 + streak) * uStrength;
  outColor = vec4(vec3(0.82, 0.9, 1.0) * a, a);
}`

// Light hanging in the air in front of something bright.
const BLOOM_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform vec3 uColour;
uniform float uStrength;
out vec4 outColor;
void main() {
  vec2 d = (vUv - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - dot(d, d)), 2.2) * uStrength;
  a += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  outColor = vec4(uColour * a, a);
}`

interface MaterialRule {
  map?: string
  scale?: [number, number]
  sway?: number
  /** Unlit: what it shows is its own light (scaled by a phase value). */
  glow?: 'screen' | 'bulb' | 'hands'
  opacity?: number
}

/**
 * Materials the page gives a texture or a behaviour, by their name in
 * the model: the rooms' shared vocabulary. A texture's scale is the
 * metres of wall (or desk, or floor) one tile of it covers, the models'
 * UVs being in metres.
 */
const RULES: Record<string, MaterialRule> = {
  wood_mid: { map: 'walnut', scale: [1.5, 3] },
  wood_dark: { map: 'rosewood', scale: [1.5, 3] },
  wood_light: { map: 'maple', scale: [1.5, 3] },
  rattan: { map: 'rattan', scale: [4, 4] },
  wicker: { map: 'rattan', scale: [4, 4] },
  log_end: { map: 'log_end' },
  brick: { map: 'brick', scale: [1 / 3.6, 1 / 2.7] },
  planks: { map: 'planks', scale: [1 / 3.2, 1 / 2.4] },
  plaster_blue: { map: 'plaster_blue', scale: [0.5, 0.5] },
  beadboard: { map: 'beadboard', scale: [1 / 0.8, 1 / 0.8] },
  desk_wood: { map: 'desk_wood', scale: [1 / 3.2, 1 / 0.8] },
  desk_oak: { map: 'desk_oak', scale: [1 / 3.2, 1 / 0.8] },
  floor: { map: 'floor', scale: [1 / 1.6, 1 / 2.4] },
  floor_oak: { map: 'floor_oak', scale: [1 / 1.6, 1 / 2.4] },
  rug: { map: 'rug' },
  cork: { map: 'cork', scale: [0.5, 0.5] },
  linen: { map: 'linen', scale: [2, 2] },
  screen: { glow: 'screen' },
  bulb: { glow: 'bulb' },
  ember: { glow: 'bulb' },
  leaf_a: { sway: 1 },
  leaf_b: { sway: 1 },
  leaf_c: { sway: 1 },
  glass: { opacity: 0.13 },
}

const GLOSS: Record<string, number> = {
  desk_wood: 0.08, desk_oak: 0.08, wood_mid: 0.06, wood_light: 0.06,
  brass: 0.75, steel: 0.5, aluminium: 0.42, lamp_green: 0.29, enamel_red: 0.22, glaze_blue: 0.28,
  ceramic: 0.32, teal: 0.18, navy: 0.16, lantern: 0.15, iron: 0.08, coffee: 0.12,
}

/** What a module's widget is written on. */
const SHEETS = new Set(['label_quote', 'label_goal', 'label_calendar', 'label_habits', 'label_tasks', 'plate', 'label_clock'])

const ruleOf = (name: string): MaterialRule => RULES[name] ?? (name.startsWith('label_') ? { map: name } : {})

export interface BakedSceneOptions {
  eco?: boolean
  canvas: HTMLCanvasElement
  /** The folder the room's files are in, ending with a slash. */
  base: string
  phase: DayPhase
  /** Called after every frame in which the camera moved (and once when ready). */
  onFrame?: () => void
  /** The GPU took the picture away (true), or gave it back: the still picture underneath stands in meanwhile. */
  onLost?: (lost: boolean) => void
  /**
   * The room as its still picture: nothing that dates it — no month on
   * the calendar, the clock at ten past ten. How the preset's poster
   * pictures are made (docs/DEVELOPING.md).
   */
  poster?: boolean
}

/**
 * A picture of light. Once the graphics card has it, the copy it came
 * from is let go — 16 MB each, eight of them in a room at night — so it
 * is fetched again should the card lose it (`relight`).
 */
async function lightPicture(loader: ImageBitmapLoader, url: string): Promise<Texture> {
  const bitmap = await loader.loadAsync(url)
  const texture = new Texture(bitmap)
  texture.flipY = false
  // No mipmaps: light is smooth, and a mip would bleed one chart's into the next.
  texture.generateMipmaps = false
  texture.minFilter = texture.magFilter = LinearFilter
  texture.needsUpdate = true
  texture.onUpdate = () => bitmap.close()
  return texture
}

async function loadLight(loader: ImageBitmapLoader, base: string, phase: DayPhase): Promise<{ A: Texture; B: Texture }> {
  const one = async (atlas: 'A' | 'B') => {
    const texture = await lightPicture(loader, `${base}light-${atlas}-${phase}.webp`)
    texture.colorSpace = SRGBColorSpace
    return texture
  }
  const [A, B] = await Promise.all([one('A'), one('B')])
  return { A, B }
}

/** A lamp's own light in one atlas: grey, so one channel of it is kept. */
async function loadLampLight(loader: ImageBitmapLoader, base: string, lamp: string, atlas: 'A' | 'B'): Promise<Texture> {
  const texture = await lightPicture(loader, `${base}lamp-${lamp}-${atlas}.webp`)
  texture.format = RedFormat
  return texture
}

export async function createBakedScene(options: BakedSceneOptions): Promise<SceneHandle> {
  const { canvas, base } = options
  // No `powerPreference`: a room that is on all day should not wake a laptop's second GPU.
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.setClearColor('#1e1710')
  const bitmaps = new ImageBitmapLoader()
  bitmaps.setOptions({
    premultiplyAlpha: 'none', colorSpaceConversion: 'none',
    ...(options.eco ? { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: 'high' as const } : {}),
  })

  let phase = options.phase
  const [manifest, gltf, firstLight] = await Promise.all([
    fetch(`${base}room.json`).then((response) => {
      if (!response.ok) throw new Error(`room.json: ${response.status}`)
      return response.json() as Promise<Manifest>
    }),
    new GLTFLoader().loadAsync(`${base}room.glb`),
    loadLight(bitmaps, base, phase),
  ]).catch((error: unknown) => {
    // A room that can't load (offline, a file missing) gives its context back and stays a picture.
    renderer.dispose()
    renderer.forceContextLoss()
    throw error
  })
  const textures = createDrawnTextures(Math.min(8, renderer.capabilities.getMaxAnisotropy()), !options.poster, manifest.scenery ?? 'city', phase, options.eco)

  // The room's look at each hour: the usual one, but for what it says of its own.
  const looks = Object.fromEntries(PHASES.map((hour) => [hour, { ...LOOK[hour], ...manifest.look?.[hour] }])) as Record<DayPhase, PhaseLook>

  // ---- shared uniforms ---------------------------------------------------
  const time: IUniform<number> = { value: 0 }
  const mix: IUniform<number> = { value: 0 }
  const exposure: IUniform<number> = { value: looks[phase].exposure }
  const sheets: IUniform<number> = { value: looks[phase].sheets }
  const none: IUniform<number> = { value: 0 }
  const lightUniforms = {
    A: { a: { value: firstLight.A }, b: { value: firstLight.A }, scaleA: { value: 1 }, scaleB: { value: 1 } },
    B: { a: { value: firstLight.B }, b: { value: firstLight.B }, scaleA: { value: 1 }, scaleB: { value: 1 } },
  }
  const scaleOf = (which: DayPhase, atlas: 'A' | 'B') => manifest.light[which]?.[atlas] ?? 1
  for (const atlas of ['A', 'B'] as const) lightUniforms[atlas].scaleA.value = lightUniforms[atlas].scaleB.value = scaleOf(phase, atlas)
  // What unlit things show: the screen, a bulb (dim glass when off), the clock's hands.
  const glowUniforms = { screen: { value: 0 }, bulb: { value: 0 }, hands: { value: 0 } }

  // ---- the lamps -----------------------------------------------------------
  // Each with how on it is now (0 to 1), and what that lights: its bulb, the inside of its shade, the room.
  const lampList = Object.entries(manifest.lamps ?? {}).map(([name, lamp]) => ({ ...lamp, name, level: 0, bulb: { value: 0 }, shade: { value: 0 } }))
  const lampNames = lampList.map((lamp) => lamp.name)
  const litLamps = lampList.filter((lamp) => lamp.light && lamp.colour).slice(0, 3)
  const lampOfNode = (node: string) => lampList.find((lamp) => lamp.nodes.includes(node))
  const switches = createLampSwitches(base, phase, (hour) => looks[hour].lamps > 0)
  const dark = new DataTexture(new Uint8Array(4), 1, 1)
  dark.needsUpdate = true
  const lampUniforms = {
    A: { maps: [0, 1, 2].map((): IUniform<Texture> => ({ value: dark })), light: { value: [new Vector3(), new Vector3(), new Vector3()] } },
    B: { maps: [0, 1, 2].map((): IUniform<Texture> => ({ value: dark })), light: { value: [new Vector3(), new Vector3(), new Vector3()] } },
  }
  /** The glows' strengths: the hour's own first, then each lamp's (the sprites' `aLamp`). */
  const spriteLamps: IUniform<number[]> = { value: [0, ...lampNames.map(() => 0)] }

  // ---- materials -----------------------------------------------------------
  const scene = new Scene()
  const white = new Color(1, 1, 1)
  const boosts = new Map<string, IUniform<number>>()
  const boostTargets = new Map<string, number>()
  const materials: Material[] = []

  function surface(name: string, colour: Color, atlas: 'A' | 'B' | '', boost: IUniform<number>, node: string): RawShaderMaterial {
    const rule = ruleOf(name)
    const map = rule.map ? textures.map(rule.map) : undefined
    const light = lightUniforms[atlas || 'B']
    const unlit = rule.glow !== undefined || atlas === ''
    const glow = rule.glow ?? (atlas === '' && rule.opacity === undefined ? 'hands' : undefined)
    const lamp = lampOfNode(node)
    const lamplit = !unlit && litLamps.length > 0
    const lampLight = lampUniforms[atlas || 'B']
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      defines: {
        ...(map || name === 'screen' ? { USE_MAP: '' } : {}),
        ...(rule.sway ? { SWAY: '' } : {}),
        ...(lamplit ? { LAMPS: '' } : {}),
        ...(!unlit && GLOSS[name] ? { POLISHED: '' } : {}),
      },
      uniforms: {
        uColor: { value: map || name === 'screen' ? white : colour },
        uMap: { value: name === 'screen' ? textures.screen : (map ?? null) },
        uUvScale: { value: new Vector2(...(rule.scale ?? [1, 1])) },
        uLightA: light.a,
        uLightB: light.b,
        uScaleA: light.scaleA,
        uScaleB: light.scaleB,
        uMix: mix,
        uLit: { value: unlit ? 0 : 1 },
        // An unlit material's light is one of the phase's values; glass shows a constant sheen.
        uEmissive: glow === 'bulb' && lamp ? lamp.bulb : glow ? glowUniforms[glow] : { value: rule.opacity !== undefined ? 0.7 : 0 },
        uBoost: boost,
        uExposure: exposure,
        uSheet: SHEETS.has(name) ? sheets : none,
        uOpacity: { value: rule.opacity ?? 1 },
        uGloss: { value: GLOSS[name] ?? 0 },
        uTime: time,
        uSway: { value: rule.sway ?? 0 },
        uRustle: rustleOf(things.idOf(node)),
        ...(lamplit
          ? { uLamp0: lampLight.maps[0], uLamp1: lampLight.maps[1], uLamp2: lampLight.maps[2], uLampLight: lampLight.light }
          : {}),
      },
      side: DoubleSide,
      transparent: rule.opacity !== undefined,
      depthWrite: rule.opacity === undefined,
    })
    material.name = name
    materials.push(material)
    return material
  }

  const root = gltf.scene
  const nodes = new Map<string, Object3D>()
  for (const node of root.children) nodes.set(node.name, node)
  const things = createThings(root.children, manifest.things ?? {}, (lamp) => {
    switches.toggle(lamp)
    lampHurry = 9
    void loadLamps()
  })
  // How hard each plant is being shaken.
  const rustles = new Map<string, IUniform<number>>()
  const unmoved: IUniform<number> = { value: 0 }
  const rustleOf = (id: string | undefined) => {
    if (!id || things.ruleOf(id)?.does !== 'rustle') return unmoved
    const uniform = rustles.get(id) ?? { value: 0 }
    rustles.set(id, uniform)
    return uniform
  }
  /** What a node of the model is to the pointer: a module's object, the cat (its three parts as one), a thing — or nothing. */
  const answering = (name: string): string | undefined => {
    if (name.startsWith('hs_')) return name
    if (/^cat(_head|_tail)?$/.test(name)) return 'cat'
    const own = things.idOf(name)
    if (own) return own
    // A lamp's bulb is its lamp.
    const lamp = lampOfNode(name)?.name
    return lamp && things.ids.find((id) => things.ruleOf(id)?.lamp === lamp)
  }
  /** Objects that are glass through and through: looked through, not at. */
  const seeThrough = new Set<string>()
  const one: IUniform<number> = { value: 1 }
  for (const node of root.children) {
    let solid = false
    const atlas = ((node.userData.atlas as string | undefined) ?? '') as 'A' | 'B' | ''
    // What the pointer can light.
    const lit = answering(node.name)
    const boost = lit ? (boosts.get(lit) ?? { value: 1 }) : one
    if (lit) boosts.set(lit, boost)
    node.traverse((object) => {
      if (!(object instanceof Mesh)) return
      const source = object.material as Material & { color?: Color }
      const name = source.name
      if (ruleOf(name).opacity === undefined) solid = true
      if (node.name === 'glass' && name === 'glass') return
      const material = surface(name, source.color?.clone() ?? white, atlas, boost, node.name)
      // A shade's inside is lit by the bake and by its own bulb.
      if (name === 'shade_inner') material.uniforms.uEmissive = lampOfNode(node.name)?.shade ?? unmoved
      object.material = material
      // Sheets of paper lie on boards: drawn after them, never fighting for depth.
      if (name.startsWith('label_')) object.renderOrder = 1
    })
    if (!solid) seeThrough.add(node.name)
  }
  scene.add(root)

  // The window's pane: a reflection that slides as the camera moves.
  const pane = { uShift: { value: 0 }, uStrength: { value: looks[phase].glass } }
  const paneMaterial = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: PANE_VERTEX, fragmentShader: PANE_FRAGMENT, uniforms: pane,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  })
  materials.push(paneMaterial)
  nodes.get('glass')?.traverse((object) => {
    if (object instanceof Mesh) object.material = paneMaterial
  })

  // ---- outside the window ------------------------------------------------
  const [cx, cy, cz] = manifest.camera.position
  const scenery = manifest.scenery ?? 'city'
  const sky = createWindowView(manifest.fx.window, { x: cx, y: cy, z: cz }, scenery, textures.scenery(scenery), time)
  sky.setPhase(phase, phase, 1)
  scene.add(sky.group)

  // ---- glows, dust and steam: one cloud of points ---------------------------
  const spriteRows: number[][] = []
  const sprite = (p: [number, number, number], size: number, kind: number, seed: number, strength: number, hex: string, lamp?: string) => {
    const c = new Color(hex)
    spriteRows.push([p[0], p[1], p[2], size, kind, seed, strength, c.r, c.g, c.b, lamp ? lampNames.indexOf(lamp) + 1 : 0])
  }
  let seedState = 7
  const seeded = () => {
    seedState = (seedState * 16807) % 2147483647
    return seedState / 2147483647
  }
  const fx = manifest.fx
  for (const bulb of fx.bulbs ?? []) {
    sprite(bulb, 0.2, 0, seeded(), 0.5, '#ffb86a', 'string')
    sprite(bulb, 0.05, 0, seeded(), 1, '#fff2d0', 'string')
  }
  if (fx.lamp) sprite(fx.lamp.pos, 0.55, 0, 0.3, 0.3, '#ffb060', 'lamp')
  if (fx.candle) {
    sprite(fx.candle, 0.3, 0, 0.6, 0.35, '#ff9a4a', 'candle')
    sprite([fx.candle[0], fx.candle[1] + 0.012, fx.candle[2]], 0.035, 3, 0.1, 1, '#ffe2a0', 'candle')
  }
  if (fx.picture_light) sprite(fx.picture_light, 0.3, 0, 0.8, 0.22, '#ffc078', 'picture')
  for (const glow of fx.glows ?? []) sprite(glow.pos, glow.size, glow.flame ? 3 : 0, seeded(), glow.strength, glow.colour, glow.lamp)
  const w = fx.window
  for (let i = 0; i < 150; i++) {
    sprite([w.x0 - 0.1 + seeded() * (w.x1 - w.x0 + 0.7), 0.85 + seeded() * 1.5, 0.15 + seeded() * 2.2], 0.006 + seeded() * 0.008, 1, seeded(), 0.35 + seeded() * 0.45, '#ffffff')
  }
  if (fx.steam) for (let i = 0; i < 5; i++) sprite(fx.steam, 0.07, 2, i / 5 + seeded() * 0.1, 0.16, '#ffffff')
  const spriteGeometry = new BufferGeometry()
  const column = (from: number, size: number) => new BufferAttribute(new Float32Array(spriteRows.flatMap((row) => row.slice(from, from + size))), size)
  spriteGeometry.setAttribute('position', column(0, 3))
  spriteGeometry.setAttribute('aLook', column(3, 4))
  spriteGeometry.setAttribute('aColour', column(7, 3))
  spriteGeometry.setAttribute('aLamp', column(10, 1))
  const spriteUniforms = {
    uTime: time, uScale: { value: 800 }, uLamps: spriteLamps, uSteam: { value: 0 }, uDust: { value: looks[phase].dust[1] },
    uDustColour: { value: new Color(looks[phase].dust[0]) }, uMap: { value: textures.glow },
  }
  const spriteMaterial = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: SPRITE_VERTEX, fragmentShader: SPRITE_FRAGMENT, uniforms: spriteUniforms,
    defines: { LAMP_COUNT: spriteLamps.value.length },
    transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true,
  })
  materials.push(spriteMaterial)
  const sprites = new Points(spriteGeometry, spriteMaterial)
  sprites.frustumCulled = false
  sprites.renderOrder = 5
  scene.add(sprites)

  const blooms: { colour: IUniform<Color>; strength: IUniform<number>; mesh: Mesh }[] = []
  const bloom = (frame: WindowFrame, grow: number, hex: string) => {
    const uniforms = { uColour: { value: new Color(hex) }, uStrength: { value: 0 } }
    const material = new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: PANE_VERTEX, fragmentShader: BLOOM_FRAGMENT, uniforms,
      transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, premultipliedAlpha: true,
    })
    materials.push(material)
    const mesh = new Mesh(new PlaneGeometry((frame.x1 - frame.x0) * grow, (frame.y1 - frame.y0) * grow), material)
    mesh.position.set((frame.x0 + frame.x1) / 2, (frame.y0 + frame.y1) / 2, frame.z + 0.3)
    mesh.renderOrder = 4
    scene.add(mesh)
    blooms.push({ colour: uniforms.uColour, strength: uniforms.uStrength, mesh })
    return blooms[blooms.length - 1]
  }
  const windowBloom = bloom(fx.window, 2.1, looks[phase].bloom[0])
  const screenBloom = fx.screen ? bloom(fx.screen, 2.4, '#7f9cff') : null

  // ---- the camera ----------------------------------------------------------
  const vfov = (2 * Math.atan(Math.tan((manifest.camera.hfov * Math.PI) / 360) / ASPECT) * 180) / Math.PI
  const restPosition = new Vector3(...manifest.camera.position)
  const rig = createCameraRig({
    aspect: ASPECT,
    vfov,
    near: 0.1,
    far: 200,
    position: restPosition,
    target: new Vector3(...manifest.camera.target),
    faces: manifest.faces ?? {},
  })
  const camera = rig.camera
  let still = false

  // ---- the hours ------------------------------------------------------------
  let from = phase
  let fading = false
  let wanted = phase
  let loading: DayPhase | null = null

  let blendNow = 1
  /** How quickly the lamps come to what they were set to, per second: a click's, or an hour's. */
  let lampHurry = 9
  let lampsMoving = false
  let thingsMoving = false

  /** What each lamp lights, as on as it is now. */
  function applyLamps() {
    lampList.forEach((lamp, i) => {
      lamp.bulb.value = 0.22 + lamp.level * 1.5
      lamp.shade.value = lamp.level * 2.2
      spriteLamps.value[i + 1] = lamp.level
    })
    litLamps.forEach((lamp, i) => {
      const bright = lamp.level * (lamp.hours[from] + (lamp.hours[phase] - lamp.hours[from]) * blendNow)
      const [r, g, b] = lamp.colour!
      for (const atlas of ['A', 'B'] as const) {
        // A lamp whose light is still on its way has none yet.
        const given = lampUniforms[atlas].maps[i].value === dark ? 0 : bright * lamp.light![atlas]
        lampUniforms[atlas].light.value[i].set(r * given, g * given, b * given)
      }
    })
  }

  /** Every lamp a little nearer to on, or off. */
  function stepLamps(dt: number) {
    lampsMoving = false
    for (const lamp of lampList) {
      const goal = switches.isOn(lamp.name) ? 1 : 0
      if (lamp.level === goal) continue
      const next = lamp.level + (goal - lamp.level) * (still ? 1 : 1 - Math.exp(-dt * lampHurry))
      lamp.level = Math.abs(goal - next) < 0.004 ? goal : next
      lampsMoving = true
    }
    if (lampsMoving) applyLamps()
  }

  /** Fetch the light of the lamps that are on. (A room by day may never need any of it.) */
  const lampsAsked = new Set<string>()
  async function loadLamps() {
    await Promise.all(
      litLamps.map(async (lamp, i) => {
        if (lampsAsked.has(lamp.name) || !switches.isOn(lamp.name)) return
        lampsAsked.add(lamp.name)
        try {
          const [A, B] = await Promise.all([loadLampLight(bitmaps, base, lamp.name, 'A'), loadLampLight(bitmaps, base, lamp.name, 'B')])
          if (disposed) {
            A.dispose()
            B.dispose()
            return
          }
          lampUniforms.A.maps[i].value = A
          lampUniforms.B.maps[i].value = B
          applyLamps()
          wake()
        } catch (error) {
          lampsAsked.delete(lamp.name)
          console.warn('[room] the room could not load the light of its', lamp.name, error)
        }
      }),
    )
  }

  function applyLook(blend: number) {
    const a = looks[from]
    const b = looks[phase]
    const lerp = (x: number, y: number) => x + (y - x) * blend
    exposure.value = lerp(a.exposure, b.exposure)
    sheets.value = lerp(a.sheets, b.sheets)
    spriteLamps.value[0] = lerp(a.lamps, b.lamps)
    glowUniforms.bulb.value = 0.22 + lerp(a.lamps, b.lamps) * 1.5
    glowUniforms.screen.value = lerp(a.screen, b.screen)
    glowUniforms.hands.value = lerp(a.hands, b.hands)
    blendNow = blend
    applyLamps()
    spriteUniforms.uDust.value = lerp(a.dust[1], b.dust[1])
    spriteUniforms.uDustColour.value.set(a.dust[0]).lerp(new Color(b.dust[0]), blend)
    pane.uStrength.value = lerp(a.glass, b.glass)
    windowBloom.colour.value.set(a.bloom[0]).lerp(new Color(b.bloom[0]), blend)
    windowBloom.strength.value = lerp(a.bloom[1], b.bloom[1]) * (dull ? 0.4 : 1)
    if (screenBloom) screenBloom.strength.value = lerp(a.screenBloom, b.screenBloom)
    sky.setPhase(from, phase, blend)
  }

  // Overcast, the window's haze dims.
  let dull = false
  for (const lamp of lampList) lamp.level = switches.isOn(lamp.name) ? 1 : 0
  applyLook(1)

  async function goTo(next: DayPhase) {
    wanted = next
    if (loading || fading || next === phase) return
    loading = next
    try {
      const light = await loadLight(bitmaps, base, next)
      if (disposed) {
        light.A.dispose()
        light.B.dispose()
        return
      }
      from = phase
      phase = next
      textures.setPhase(next)
      // A new hour: the lamps are as they are at it.
      switches.setPhase(next)
      lampHurry = 1.4
      void loadLamps()
      for (const atlas of ['A', 'B'] as const) {
        lightUniforms[atlas].b.value = light[atlas]
        lightUniforms[atlas].scaleB.value = scaleOf(next, atlas)
      }
      mix.value = still ? 1 : 0
      fading = true
      wake()
    } catch (error) {
      console.warn('[room] the room could not load its light for', next, error)
    } finally {
      loading = null
    }
  }

  function endFade() {
    fading = false
    for (const atlas of ['A', 'B'] as const) {
      const uniforms = lightUniforms[atlas]
      if (uniforms.a.value !== uniforms.b.value) uniforms.a.value.dispose()
      uniforms.a.value = uniforms.b.value
      uniforms.scaleA.value = uniforms.scaleB.value
    }
    mix.value = 0
    from = phase
    applyLook(1)
    if (wanted !== phase) void goTo(wanted)
  }

  // ---- the loop ------------------------------------------------------------
  const hands = {
    hour: nodes.get('dyn_clock_hour'),
    minute: nodes.get('dyn_clock_minute'),
    second: nodes.get('dyn_clock_second'),
  }
  const cat = { body: nodes.get('cat'), head: nodes.get('cat_head'), tail: nodes.get('cat_tail') }
  /** Seconds since the cat was petted: it looks up, swishes its tail, and settles again. */
  let petted = 1e9
  let curious = true
  let flight = 1
  let disposed = false
  /** The graphics card has lost what it was given, and does not have it all back yet. */
  let gone = false
  let lastDay = ''
  let viewWidth = 0
  let viewHeight = 0
  const started = performance.now()

  function resize() {
    if (viewWidth === 0) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, loop.ratioCap()))
    renderer.setSize(viewWidth, viewHeight, false)
    const scale = rig.focal() * renderer.getPixelRatio()
    spriteUniforms.uScale.value = scale
    sky.setScale(scale)
  }

  function step(now: number, dt: number): boolean {
    const seconds = (now - started) / 1000
    // The shaders' clock starts over every few hours: a float this size still counts in milliseconds.
    time.value = seconds % 16384

    const { travelling, hurrying } = rig.step(dt, seconds)
    pane.uShift.value = (rig.position.x - restPosition.x) * 1.4

    if (fading) {
      mix.value = Math.min(1, mix.value + dt / 2.5)
      applyLook(mix.value)
      if (mix.value >= 1) endFade()
    }

    stepLamps(dt)
    if (still) {
      things.settle()
      thingsMoving = false
    } else thingsMoving = things.step(dt)
    spriteUniforms.uSteam.value = things.steam()
    for (const [id, uniform] of rustles) uniform.value = things.rustle(id)

    // What the pointer is on brightens. (It stays where it is: the page's words lie on it.)
    for (const [name, boost] of boosts) {
      const goal = boostTargets.get(name) ?? 1
      boost.value += (goal - boost.value) * (still ? 1 : Math.min(1, dt * 9))
    }

    const clock = options.poster ? new Date(2000, 0, 1, 10, 10, 30) : new Date()
    const minutes = clock.getMinutes() + clock.getSeconds() / 60
    if (hands.hour) hands.hour.rotation.z = -(((clock.getHours() % 12) + minutes / 60) / 12) * Math.PI * 2
    if (hands.minute) hands.minute.rotation.z = -(minutes / 60) * Math.PI * 2
    if (hands.second) {
      hands.second.visible = !still
      hands.second.rotation.z = -(clock.getSeconds() / 60) * Math.PI * 2
    }
    const day = clock.toDateString()
    if (day !== lastDay) {
      lastDay = day
      textures.setDate(clock)
    }
    // The cat: asleep, or curious. Keep the baked pose in stills and reduced motion.
    if (still) petted = PET_SECONDS
    else petted = Math.min(PET_SECONDS, petted + dt)
    const pose = catPose(still ? 0 : seconds, petted, curious)
    if (cat.body) cat.body.scale.y = pose.breath
    if (cat.head) cat.head.rotation.set(pose.tilt, pose.turn, pose.lift)
    if (cat.tail) cat.tail.rotation.y = pose.swish

    if (flight < 1) {
      flight = still ? 1 : Math.min(1, flight + dt / (phase === 'night' ? 1.4 : 4))
      sky.setFlight(flight)
    }
    sky.update(seconds, dt)
    if (!gone) renderer.render(scene, camera)
    if (travelling) options.onFrame?.()
    return hurrying
  }

  function boostsMoving(): boolean {
    for (const [name, boost] of boosts) if (Math.abs((boostTargets.get(name) ?? 1) - boost.value) > 0.003) return true
    return false
  }

  const loop = createFrameLoop({
    eco: options.eco,
    step,
    busy: () => flight < 1 || fading || boostsMoving() || petted < PET_SECONDS || lampsMoving || thingsMoving,
    ready: () => !disposed && viewWidth > 0,
    onSlow: resize,
    calls: () => renderer.info.render.calls,
    // A still room still tells the time.
    stillEvery: 20_000,
  })
  /** Something changed. A room drawing no frames of its own is shown it at once — a fade ended where it would end. */
  const wake = () =>
    loop.wake(() => {
      if (!fading) return
      mix.value = 1
      applyLook(1)
      endFade()
    })

  const raycaster = new Raycaster()
  const ndc = new Vector2()
  const topOf = (object: Object3D) => {
    let node: Object3D | null = object
    while (node && node.parent !== root) node = node.parent
    return node
  }
  // What answers the pointer.
  const glass = nodes.get('glass')
  const pickable = root.children.filter((node) => answering(node.name))
  // The small things are easier to hit than they are large: a little room round each.
  const around: { id: string; box: Box3 }[] = []
  for (const id of things.ids) {
    const box = new Box3()
    for (const node of root.children) if (things.idOf(node.name) === id) box.expandByObject(node)
    if (!box.isEmpty() && box.getSize(new Vector3()).length() < 0.5) around.push({ id, box: box.expandByScalar(0.014) })
  }
  const nearby = things.ids.flatMap((id) => (things.ruleOf(id)?.near ?? []).map((p) => ({ id, p: new Vector3(...p), reach: things.ruleOf(id)?.reach ?? 0.05 })))
  /** What of the small things a ray passes close by. */
  function closeTo(ray: Ray): string | undefined {
    const at = new Vector3()
    let nearest = Infinity
    let found: string | undefined
    for (const { id, box } of around) {
      const distance = ray.intersectBox(box, at) ? at.distanceTo(ray.origin) : Infinity
      if (distance < nearest) [nearest, found] = [distance, id]
    }
    return found ?? nearby.find(({ p, reach }) => ray.distanceSqToPoint(p) < reach * reach)?.id
  }

  /** The light, fetched again: the card lost it, and it was the only copy. */
  async function relight() {
    for (const atlas of ['A', 'B'] as const) for (const map of lampUniforms[atlas].maps) map.value = dark
    lampsAsked.clear()
    const hour = phase
    const [light] = await Promise.all([loadLight(bitmaps, base, hour), loadLamps()])
    if (disposed || phase !== hour) {
      light.A.dispose()
      light.B.dispose()
      return
    }
    for (const atlas of ['A', 'B'] as const) {
      lightUniforms[atlas].b.value = light[atlas]
      lightUniforms[atlas].scaleB.value = scaleOf(hour, atlas)
    }
    endFade()
  }

  // Drop Three's per-context disposal listeners before a restored renderer uploads the same
  // objects again. Their CPU geometry and source images are still available for that upload.
  function releaseGpuResources() {
    sky.dispose()
    textures.dispose()
    for (const material of materials) material.dispose()
    spriteGeometry.dispose()
    for (const entry of blooms) entry.mesh.geometry.dispose()
    root.traverse((object) => {
      if (object instanceof Mesh) object.geometry.dispose()
    })
    for (const atlas of ['A', 'B'] as const) {
      lightUniforms[atlas].a.value.dispose()
      lightUniforms[atlas].b.value.dispose()
      for (const map of lampUniforms[atlas].maps) map.value.dispose()
    }
  }

  // After standby or a driver restart the context can go; when it returns
  // three.js rebuilds everything but the light.
  const lost = (event: Event) => {
    event.preventDefault()
    gone = true
    releaseGpuResources()
    if (!disposed) options.onLost?.(true)
  }
  const restored = () => {
    relight()
      .then(() => {
        gone = false
        if (disposed) return
        resize()
        loop.renderOnce()
        options.onFrame?.()
        options.onLost?.(false)
      })
      .catch((error: unknown) => console.warn('[room] the room could not load its light again', error))
  }
  canvas.addEventListener('webglcontextlost', lost)
  void loadLamps()
  canvas.addEventListener('webglcontextrestored', restored)

  return {
    setPhase(next) {
      if (PHASES.includes(next)) void goTo(next)
    },
    setWeather(kind) {
      sky.setWeather(kind)
      dull = kind !== undefined && kind !== 'sunny'
      if (!fading) applyLook(1)
      wake()
    },
    setView(stage, width, height) {
      viewWidth = Math.max(1, Math.round(width))
      viewHeight = Math.max(1, Math.round(height))
      rig.setView(stage, width, height)
      resize()
      loop.schedule()
      loop.renderOnce()
      options.onFrame?.()
    },
    setPointer(x, y) {
      rig.setPointer(x, y)
      loop.nudge()
    },
    setFocus(target, preview) {
      if (rig.setFocus(target, preview)) wake()
    },
    faces: rig.faces,
    panelBox: rig.panelBox,
    quad: rig.quad,
    settledOn: rig.settledOn,
    objectAt(x, y) {
      if (viewWidth === 0) return null
      ndc.set((x / viewWidth) * 2 - 1, 1 - (y / viewHeight) * 2)
      raycaster.setFromCamera(ndc, camera)
      const hit = raycaster.intersectObjects(pickable, true)[0]
      const node = hit && topOf(hit.object)
      const id = node ? answering(node.name) : closeTo(raycaster.ray)
      if (!id && !still && glass && raycaster.intersectObject(glass, true).length) return { node: 'glass' }
      if (!id) return null
      return id.startsWith('hs_') ? { node: id, target: id.slice(3) } : { node: id }
    },
    touch(node) {
      if (node === 'glass' && !still) {
        flight = 0
        wake()
        return true
      }
      if (node !== 'cat') {
        if (!things.touch(node)) return false
        thingsMoving = true
        wake()
        return true
      }
      // Petted again while it is still looking: it keeps looking.
      if (petted >= PET_SECONDS) curious = !curious
      petted = petted < PET_SECONDS ? Math.min(petted, 0.5) : 0
      wake()
      return true
    },
    setHover(node) {
      for (const name of boosts.keys()) boostTargets.set(name, name === node ? 1.22 : 1)
      wake()
    },
    setStill(next) {
      if (still === next) return
      still = next
      rig.setStill(next)
      loop.setStill(next)
      loop.renderOnce()
      options.onFrame?.()
    },
    setRunning(next) {
      if (loop.setRunning(next) && next) loop.renderOnce()
    },
    pick(xPercent, yPercent) {
      ndc.set((xPercent / 100) * 2 - 1, 1 - (yPercent / 100) * 2)
      raycaster.setFromCamera(ndc, rig.rest)
      // Glass is looked through, not at.
      const hit = raycaster.intersectObject(root, true).find((entry) => !seeThrough.has(topOf(entry.object)?.name ?? ''))
      if (!hit) {
        const far = raycaster.ray.at(8, new Vector3())
        return { point: [far.x, far.y, far.z], node: null }
      }
      const node = topOf(hit.object)
      const lit = node && answering(node.name)
      return { point: [hit.point.x, hit.point.y, hit.point.z], node: lit && boosts.has(lit) ? lit : null }
    },
    project: rig.project,
    stats: loop.stats,
    dispose() {
      disposed = true
      loop.dispose()
      releaseGpuResources()
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      renderer.dispose()
      // Hand the context back now, not whenever the canvas is collected.
      renderer.forceContextLoss()
    },
  }
}
