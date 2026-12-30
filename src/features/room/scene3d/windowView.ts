import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  GLSL3,
  Group,
  LineSegments,
  Mesh,
  NormalBlending,
  PlaneGeometry,
  Points,
  RawShaderMaterial,
  Vector2,
  type IUniform,
  type Texture,
} from 'three'
import type { DayPhase } from '@/core/theme/daylight'
import type { WeatherKind } from '../WeatherLayer'

/**
 * What a baked room's window looks out on: a sky, three depths of
 * scenery that slide against each other as the camera moves, and the
 * weather. Everything is placed by where it should appear in the window
 * from the camera at rest ("window fractions": 0 at the sill, 1 at the
 * head), so the view is composed like a drawn one and still has real
 * depth. Which view it is — the city, a forest under mountains, the sea
 * — is the room's to say (`scenery` in its room.json).
 */

export interface WindowFrame {
  x0: number
  x1: number
  y0: number
  y1: number
  z: number
}

export type SceneryKind = 'city' | 'forest' | 'sea'

interface SkyLook {
  low: string
  mid: string
  top: string
  /** Sun or moon: where in the window (across, up), its colour, disc size and glow. */
  sun: [number, number]
  sunColour: string
  sunSize: number
  glow: number
  stars: number
  clouds: number
  cloudLit: string
  cloudDark: string
  /** The layers' bodies, far to near. */
  layers: [string, string, string]
  /** What is lit in them — windows, a lighthouse, glints on water — and how lit, far to near. */
  windows: string
  lights: [number, number, number]
  /** What is pale in them whatever the hour: snow, sails. */
  pale: string
  /** And what is deep: foliage, the shaded side of a peak. */
  deep: string
}

/** A layer of scenery: [depth, the window fractions two heights of its picture reach, those heights' share of the picture]. */
type Layer = [z: number, f0: number, f1: number, share0: number, share1: number]

interface Scenery {
  looks: Record<DayPhase, SkyLook>
  /** Far to near, each drawn by drawnTextures.ts (`scenery`). */
  layers: [Layer, Layer, Layer]
}

const SCENERY: Record<SceneryKind, Scenery> = {
  // Rooftops, three streets deep, and the water tower every loft looks out on.
  city: {
    looks: {
      day: {
        low: '#dcecf7', mid: '#a4cdf0', top: '#5f9fe0',
        sun: [0.12, 1.25], sunColour: '#fff8e6', sunSize: 0.05, glow: 0.5, stars: 0,
        clouds: 0.34, cloudLit: '#ffffff', cloudDark: '#c8d6e6',
        layers: ['#b9cadd', '#93a7c0', '#6c7f9a'], windows: '#dbe9f6', lights: [0.22, 0.22, 0.22], pale: '#ffffff', deep: '#56677f',
      },
      dusk: {
        low: '#ffc98a', mid: '#e8708a', top: '#4a3578',
        sun: [0.33, 0.6], sunColour: '#fff0c4', sunSize: 0.058, glow: 1.0, stars: 0.25,
        clouds: 0.4, cloudLit: '#ffb07a', cloudDark: '#6a4578',
        layers: ['#b06a80', '#6a3f66', '#2c1c3c'], windows: '#ffd27a', lights: [0.9, 0.9, 0.9], pale: '#ffd9c0', deep: '#22152e',
      },
      night: {
        low: '#2a3566', mid: '#141d42', top: '#070b1e',
        sun: [0.72, 0.84], sunColour: '#eef2ff', sunSize: 0.045, glow: 0.35, stars: 1,
        clouds: 0.3, cloudLit: '#3a4670', cloudDark: '#0c1230',
        layers: ['#1c2548', '#11172e', '#090c1c'], windows: '#ffcf7a', lights: [1, 1, 1], pale: '#8a96c8', deep: '#06080f',
      },
    },
    layers: [
      [-46, 0.4, 0.58, 0.18, 0.5],
      [-22, 0.2, 0.56, 0.25, 0.72],
      [-9.5, 0.04, 0.34, 0.3, 0.6],
    ],
  },
  // Snow on the peaks, a ridge of pines, and tall firs close to the glass; a cabin's window lit across the valley.
  forest: {
    looks: {
      day: {
        low: '#e6f1f8', mid: '#a9d0ee', top: '#5a9ad8',
        sun: [0.2, 1.3], sunColour: '#fffaf0', sunSize: 0.05, glow: 0.45, stars: 0,
        clouds: 0.26, cloudLit: '#ffffff', cloudDark: '#c4d4e4',
        layers: ['#8fa6c4', '#4f7466', '#2c4a3c'], windows: '#ffe9b0', lights: [0, 0.15, 0.15], pale: '#f8fbff', deep: '#6d84a8',
      },
      dusk: {
        low: '#ffcf9a', mid: '#e98a8a', top: '#4b3d7e',
        sun: [0.24, 0.52], sunColour: '#fff0c8', sunSize: 0.055, glow: 0.95, stars: 0.3,
        clouds: 0.36, cloudLit: '#ffb58a', cloudDark: '#6c4a7c',
        layers: ['#8a6a96', '#3d4258', '#1c2630'], windows: '#ffc86a', lights: [0, 1, 1], pale: '#ffc4b0', deep: '#5c4a78',
      },
      night: {
        low: '#22335e', mid: '#111b3c', top: '#060a1a',
        sun: [0.7, 0.86], sunColour: '#eef3ff', sunSize: 0.045, glow: 0.4, stars: 1,
        clouds: 0.22, cloudLit: '#34436c', cloudDark: '#0b1128',
        layers: ['#26335a', '#101a2c', '#070d16'], windows: '#ffc060', lights: [0, 1, 1], pale: '#93a6d8', deep: '#182244',
      },
    },
    layers: [
      [-60, 0.3, 0.74, 0.2, 0.82],
      [-26, 0.12, 0.44, 0.2, 0.7],
      [-8, 0.0, 0.72, 0.1, 0.9],
    ],
  },
  // The sea to a level horizon, a headland with its lighthouse and a sail or two, and the harbour's roofs below.
  sea: {
    looks: {
      day: {
        low: '#e2f2f8', mid: '#9fd2ee', top: '#4f9ede',
        sun: [0.78, 1.3], sunColour: '#fffbe8', sunSize: 0.05, glow: 0.5, stars: 0,
        clouds: 0.3, cloudLit: '#ffffff', cloudDark: '#cbdcea',
        layers: ['#3f8fbe', '#6f9a8a', '#c98a66'], windows: '#fffdf0', lights: [0.55, 0.1, 0.12], pale: '#ffffff', deep: '#2f5a44',
      },
      dusk: {
        low: '#ffd28a', mid: '#f08a7a', top: '#5a4a8e',
        sun: [0.6, 0.47], sunColour: '#fff2c0', sunSize: 0.062, glow: 1.0, stars: 0.2,
        clouds: 0.38, cloudLit: '#ffb878', cloudDark: '#765082',
        layers: ['#8a6a92', '#4a3f5e', '#3a2636'], windows: '#ffd884', lights: [0.9, 1, 0.95], pale: '#ffd2b4', deep: '#2a2a3c',
      },
      night: {
        low: '#24386a', mid: '#121d44', top: '#060a1e',
        sun: [0.34, 0.8], sunColour: '#f0f4ff', sunSize: 0.048, glow: 0.42, stars: 1,
        clouds: 0.26, cloudLit: '#38487a', cloudDark: '#0c1230',
        layers: ['#14224c', '#0c1430', '#080a18'], windows: '#ffd890', lights: [0.5, 1, 1], pale: '#9aa8d8', deep: '#060a14',
      },
    },
    layers: [
      [-64, 0.0, 0.4, 0.1, 0.5],
      [-40, 0.2, 0.56, 0.2, 0.74],
      [-9, -0.14, 0.2, 0.1, 0.62],
    ],
  },
}

const SKY_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform mat4 modelMatrix;
uniform vec4 uFrame;
out vec2 vF;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vF = world.xy * uFrame.xy + uFrame.zw;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const SKY_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vF;
uniform vec3 uLow, uMid, uTop, uSunColour, uCloudLit, uCloudDark;
uniform vec2 uSun;
uniform float uSunSize, uGlow, uStars, uClouds, uTime, uFlash, uFlight;
out vec4 outColor;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Each octave turned against the last, so the grid of the noise never shows.
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = TURN * p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
void main() {
  float f = vF.y;
  vec3 c = mix(uLow, uMid, smoothstep(0.36, 0.68, f));
  c = mix(c, uTop, smoothstep(0.62, 1.2, f));
  vec2 d = (vF - uSun) * vec2(1.19, 1.0);
  float r = length(d);
  c += uSunColour * uGlow * (exp(-r * 3.2) * 0.55 + exp(-r * 11.0) * 0.5);
  vec2 sp = vF * vec2(70.0, 59.0);
  vec2 cell = floor(sp);
  float h = hash(cell);
  vec2 at = fract(sp) - 0.5 - (vec2(hash(cell + 1.7), hash(cell + 9.1)) - 0.5) * 0.6;
  float star = step(0.9, h) * smoothstep(0.16, 0.0, length(at));
  c += vec3(0.9, 0.94, 1.0) * star * uStars * (0.55 + 0.45 * sin(uTime * (0.6 + h * 2.0) + h * 40.0)) * smoothstep(0.4, 0.75, f);
  // Long, wind-drawn clouds: the noise pulled sideways, then stirred by itself.
  vec2 q = vec2(vF.x * 2.2 + uTime * 0.008, f * 6.5 - uTime * 0.002);
  q += (vec2(fbm(q * 0.7 + 3.1), fbm(q * 0.7 + 17.3)) - 0.5) * 1.6;
  float n = fbm(q);
  float band = 0.55 + 0.6 * smoothstep(0.35, 0.95, f);
  float cover = smoothstep(1.0 - uClouds, 1.0 - uClouds + 0.3, n * band + uClouds * 0.25);
  vec3 cloud = mix(uCloudDark, uCloudLit, clamp(n * 1.5 - 0.3 + (uSun.y - f) * 0.7, 0.0, 1.0));
  c = mix(c, cloud, cover * 0.86);
  // A tap on the glass sends two birds across the sky, or a falling star
  // after dark. The existing sky pass keeps the mountains in front.
  if (uFlight < 1.0) {
    if (uStars > 0.5) {
      vec2 d = vF - mix(vec2(0.88, 0.94), vec2(0.14, 0.57), uFlight);
      float along = dot(d, vec2(0.8944, 0.4472));
      float across = abs(dot(d, vec2(-0.4472, 0.8944)));
      float streak = exp(-across * 420.0 - abs(along) * (along < 0.0 ? 500.0 : 14.0));
      c += vec3(0.86, 0.94, 1.0) * (streak + 0.6 * exp(-length(d) * 95.0)) * sin(3.14159 * uFlight);
    } else {
      for (int i = 0; i < 2; i++) {
        float t = uFlight - float(i) * 0.07;
        vec2 p = vF - vec2(t * 1.32 - 0.12, 0.76 + sin(t * 5.0) * 0.045 - float(i) * 0.05);
        float wing = abs(p.x) / (0.029 - float(i) * 0.008);
        float arc = wing * (0.015 * sin(t * 51.0) + 0.017 * (1.0 - wing));
        c = mix(c, vec3(0.055, 0.063, 0.103), 0.86 * (1.0 - smoothstep(0.001, 0.005, abs(p.y - arc))) * (1.0 - smoothstep(0.6, 1.0, wing)));
      }
    }
  }
  c = mix(c, uSunColour * 1.5, smoothstep(uSunSize, uSunSize * 0.8, r) * (1.0 - cover * 0.7));
  c += uFlash * vec3(0.55, 0.62, 0.8);
  outColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`

const CITY_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec2 vUv;
void main() {
  vUv = vec2(uv.x, 1.0 - uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const CITY_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D uMap;
uniform vec3 uBody, uWindows, uHaze, uPale, uDeep;
uniform float uLights, uFlash, uTime;
out vec4 outColor;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec4 t = texture(uMap, vUv);
  // The picture's channels: what is lit in red (how cool, in green), what is deep in green alone, what is always pale in blue.
  // Now and then a window goes dark, or comes on.
  vec2 cell = floor(vUv * vec2(170.0, 42.0));
  float on = step(0.22, fract(hash(cell) + floor(uTime * 0.05 + hash(cell + 3.1)) * 0.37));
  vec3 body = mix(uBody, uHaze, (1.0 - vUv.y) * 0.25);
  body = mix(body, uDeep, t.g * step(t.r, 0.004));
  vec3 window = mix(uWindows, vec3(0.62, 0.78, 1.0), t.g * 0.8);
  vec3 c = mix(body, window, t.r * uLights * on);
  c = mix(c, uPale, t.b);
  c += uFlash * vec3(0.12, 0.14, 0.2);
  outColor = vec4(pow(c, vec3(1.0 / 2.2)), t.a);
}`

const RAIN_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 aSeed;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime, uSpeed, uSlant, uSway, uSize, uScale;
uniform vec3 uBox;
out float vAlpha;
void main() {
  vec3 p = position;
  float fall = uTime * uSpeed * (0.75 + aSeed.x * 0.5);
  // The tail of a streak rides above its head: both wrap together.
  float y = mod(p.y - fall, uBox.y) + aSeed.y;
  p.x += (uBox.y - y) * uSlant + sin(uTime * 0.7 + aSeed.x * 40.0) * uSway;
  p.y = y - uBox.y * 0.3;
  vAlpha = 0.35 + aSeed.x * 0.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`

const RAIN_FRAGMENT = /* glsl */ `
precision highp float;
in float vAlpha;
uniform vec3 uColour;
uniform float uOpacity, uRound;
out vec4 outColor;
void main() {
  float soft = 1.0;
  if (uRound > 0.5) soft = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5));
  outColor = vec4(uColour, vAlpha * uOpacity * soft);
}`

function colour(hex: string): Color {
  return new Color(hex)
}

export interface WindowView {
  group: Group
  /** Blend towards an hour's sky: `mix` runs 0 to 1 from the hour before. */
  setPhase(from: DayPhase, to: DayPhase, mix: number): void
  setWeather(kind: WeatherKind | undefined): void
  /** Pixels per metre at one metre: sizes the snow. */
  setScale(scale: number): void
  setFlight(progress: number): void
  update(time: number, dt: number): void
  dispose(): void
}

export function createWindowView(
  window_: WindowFrame,
  camera: { x: number; y: number; z: number },
  kind: SceneryKind,
  /** The scenery's three pictures, far to near (drawnTextures.ts). */
  pictures: Texture[],
  time: IUniform<number>,
): WindowView {
  const scenery = SCENERY[kind] ?? SCENERY.city
  const LOOKS = scenery.looks
  const group = new Group()
  const span = { w: window_.x1 - window_.x0, h: window_.y1 - window_.y0 }
  const reach = camera.z - window_.z
  /** World height at depth z that shows at window fraction f from the camera at rest. */
  const heightAt = (f: number, z: number) => camera.y + (window_.y0 + span.h * f - camera.y) * ((camera.z - z) / reach)
  const acrossAt = (g: number, z: number) => camera.x + (window_.x0 + span.w * g - camera.x) * ((camera.z - z) / reach)

  // The sky: one far sheet, wide enough for every place the camera goes.
  const skyZ = -70
  const k = reach / (camera.z - skyZ)
  const sky = {
    uFrame: { value: [k / span.w, k / span.h, (camera.x * (1 - k) - window_.x0) / span.w, (camera.y * (1 - k) - window_.y0) / span.h] },
    uLow: { value: new Color() }, uMid: { value: new Color() }, uTop: { value: new Color() },
    uSunColour: { value: new Color() }, uCloudLit: { value: new Color() }, uCloudDark: { value: new Color() },
    uSun: { value: new Vector2() },
    uSunSize: { value: 0.05 }, uGlow: { value: 0 }, uStars: { value: 0 }, uClouds: { value: 0.3 },
    uTime: time, uFlash: { value: 0 }, uFlight: { value: 1 },
  }
  const skyMesh = new Mesh(
    new PlaneGeometry(1, 1),
    new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, uniforms: sky, depthWrite: false }),
  )
  skyMesh.scale.set(acrossAt(6, skyZ) - acrossAt(-5, skyZ), heightAt(5, skyZ) - heightAt(-4, skyZ), 1)
  skyMesh.position.set((acrossAt(6, skyZ) + acrossAt(-5, skyZ)) / 2, (heightAt(5, skyZ) + heightAt(-4, skyZ)) / 2, skyZ)
  skyMesh.renderOrder = -10
  group.add(skyMesh)

  const cities = scenery.layers.map(([z, f0, f1, share0, share1], index) => {
    const height = (heightAt(f1, z) - heightAt(f0, z)) / (share1 - share0)
    const bottom = heightAt(f0, z) - height * share0
    const width = height * 4
    const uniforms = {
      uMap: { value: pictures[index] },
      uBody: { value: new Color() }, uWindows: { value: new Color() }, uHaze: { value: new Color() }, uPale: { value: new Color() }, uDeep: { value: new Color() },
      uLights: { value: 0 }, uFlash: sky.uFlash, uTime: time,
    }
    const mesh = new Mesh(
      new PlaneGeometry(1, 1),
      new RawShaderMaterial({
        glslVersion: GLSL3, vertexShader: CITY_VERTEX, fragmentShader: CITY_FRAGMENT, uniforms,
        transparent: true, depthWrite: false, blending: NormalBlending,
      }),
    )
    mesh.scale.set(width, height, 1)
    mesh.position.set((acrossAt(0, z) + acrossAt(1, z)) / 2 + width * (kind === 'city' && index === 2 ? 0.06 : 0), bottom + height / 2, z)
    mesh.renderOrder = -9 + index
    group.add(mesh)
    return uniforms
  })

  // Weather falls between the glass and the nearest roofs.
  const box = { x: 9, y: 7, z: 8 }
  const drops = 520
  const positions = new Float32Array(drops * 3)
  const seeds = new Float32Array(drops * 2)
  let state = 99
  const rnd = () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
  for (let i = 0; i < drops; i++) {
    positions.set([rnd() * box.x - box.x * 0.7, rnd() * box.y, window_.z - 0.5 - rnd() * box.z], i * 3)
    seeds.set([rnd(), 0], i * 2)
  }
  // Rain is drawn as lines: every drop twice, the second its tail.
  const linePositions = new Float32Array(drops * 6)
  const lineSeeds = new Float32Array(drops * 4)
  for (let i = 0; i < drops; i++) {
    linePositions.set([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]], i * 6)
    linePositions.set([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]], i * 6 + 3)
    lineSeeds.set([seeds[i * 2], 0, seeds[i * 2], 0.22], i * 4)
  }
  const fall = {
    uTime: time, uSpeed: { value: 9 }, uSlant: { value: 0.12 }, uSway: { value: 0 }, uSize: { value: 0 }, uScale: { value: 800 },
    uBox: { value: [box.x, box.y, box.z] }, uColour: { value: colour('#cfe0ff') }, uOpacity: { value: 0 }, uRound: { value: 0 },
  }
  const fallMaterial = () =>
    new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: RAIN_VERTEX, fragmentShader: RAIN_FRAGMENT, uniforms: fall,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    })
  const rainGeometry = new BufferGeometry()
  rainGeometry.setAttribute('position', new BufferAttribute(linePositions, 3))
  rainGeometry.setAttribute('aSeed', new BufferAttribute(lineSeeds, 2))
  const rain = new LineSegments(rainGeometry, fallMaterial())
  const snowGeometry = new BufferGeometry()
  snowGeometry.setAttribute('position', new BufferAttribute(positions, 3))
  snowGeometry.setAttribute('aSeed', new BufferAttribute(seeds, 2))
  const snow = new Points(snowGeometry, fallMaterial())
  for (const object of [rain, snow]) {
    object.frustumCulled = false
    object.visible = false
    object.renderOrder = -5
    group.add(object)
  }

  let weather: WeatherKind | undefined
  let base: { clouds: number; glow: number } = { clouds: 0.3, glow: 0.5 }
  let flashAt = 0
  let flash = 0

  function applyWeather() {
    const wet = weather === 'rain' || weather === 'thunder'
    rain.visible = wet
    snow.visible = weather === 'snow'
    fall.uRound.value = weather === 'snow' ? 1 : 0
    fall.uSpeed.value = weather === 'snow' ? 0.55 : weather === 'thunder' ? 11 : 9
    fall.uSlant.value = weather === 'snow' ? 0.02 : 0.12
    fall.uSway.value = weather === 'snow' ? 0.12 : 0
    fall.uSize.value = weather === 'snow' ? 0.035 : 0
    fall.uOpacity.value = weather === 'snow' ? 0.85 : wet ? 0.55 : 0
    const overcast = wet || weather === 'snow' ? 0.82 : weather === 'cloudy' ? 0.7 : weather === 'sunny' ? 0.12 : base.clouds
    sky.uClouds.value = overcast
    sky.uGlow.value = base.glow * (weather === 'sunny' ? 1.5 : wet || weather === 'snow' ? 0.35 : weather === 'cloudy' ? 0.6 : 1)
  }

  return {
    group,
    setPhase(from, to, mix) {
      const a = LOOKS[from]
      const b = LOOKS[to]
      const blend = (target: Color, x: string, y: string) => target.copy(colour(x)).lerp(colour(y), mix)
      const lerp = (x: number, y: number) => x + (y - x) * mix
      blend(sky.uLow.value, a.low, b.low)
      blend(sky.uMid.value, a.mid, b.mid)
      blend(sky.uTop.value, a.top, b.top)
      blend(sky.uCloudLit.value, a.cloudLit, b.cloudLit)
      blend(sky.uCloudDark.value, a.cloudDark, b.cloudDark)
      // The sun sets and the moon rises: the old one sinks out as the new one comes up.
      const rising = mix >= 0.5 ? b : a
      const height = mix >= 0.5 ? (1 - mix) * 2 : mix * 2
      sky.uSunColour.value.copy(colour(rising.sunColour))
      sky.uSun.value.set(rising.sun[0], from === to ? rising.sun[1] : rising.sun[1] - height * 1.2)
      sky.uSunSize.value = rising.sunSize
      sky.uStars.value = lerp(a.stars, b.stars)
      base = { clouds: lerp(a.clouds, b.clouds), glow: lerp(a.glow, b.glow) }
      cities.forEach((uniforms, index) => {
        blend(uniforms.uBody.value, a.layers[index], b.layers[index])
        blend(uniforms.uWindows.value, a.windows, b.windows)
        blend(uniforms.uHaze.value, a.low, b.low)
        blend(uniforms.uPale.value, a.pale, b.pale)
        blend(uniforms.uDeep.value, a.deep, b.deep)
        uniforms.uLights.value = lerp(a.lights[index], b.lights[index])
      })
      applyWeather()
    },
    setWeather(kind) {
      weather = kind
      applyWeather()
    },
    setScale(scale) {
      fall.uScale.value = scale
    },
    setFlight(progress) {
      sky.uFlight.value = progress
    },
    update(now, dt) {
      if (weather === 'thunder') {
        if (now > flashAt) {
          flash = 1
          flashAt = now + 3 + Math.random() * 9
        }
        flash = Math.max(0, flash - dt * 2.6)
        // Lightning stutters before it fades.
        sky.uFlash.value = flash * (flash > 0.6 && Math.sin(now * 60) > 0 ? 0.4 : 1) * 0.9
      } else if (sky.uFlash.value !== 0) {
        sky.uFlash.value = 0
      }
    },
    dispose() {
      group.traverse((object) => {
        if (object instanceof Mesh || object instanceof Points || object instanceof LineSegments) {
          object.geometry.dispose()
          ;(object.material as RawShaderMaterial).dispose()
        }
      })
    },
  }
}
