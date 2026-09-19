import { useMemo } from 'react'

export type WeatherKind = 'rain' | 'snow' | 'thunder' | 'cloudy' | 'sunny'

/** Region of the artwork (percent of the room area) weather appears in. */
export interface WeatherRegion {
  x: number
  y: number
  w: number
  h: number
}

const FULL_SCENE: WeatherRegion[] = [{ x: 0, y: 0, w: 100, h: 100 }]

/** Conditions that read sensibly without a window to live in. */
export const FULL_SCENE_KINDS: WeatherKind[] = ['rain', 'snow', 'thunder']

interface Particle {
  left: number
  delay: number
  duration: number
  opacity: number
  sway: number
}

function makeParticles(count: number, falling: 'rain' | 'snow'): Particle[] {
  return Array.from({ length: count }, () => ({
    left: Math.random() * 100,
    // Negative delays scatter particles mid-flight from the first frame.
    delay: -Math.random() * 16,
    duration: falling === 'rain' ? 0.9 + Math.random() * 0.9 : 7 + Math.random() * 9,
    opacity: falling === 'rain' ? 0.3 + Math.random() * 0.3 : 0.45 + Math.random() * 0.4,
    sway: 2.5 + Math.random() * 3.5,
  }))
}

interface Cloud {
  top: number
  height: number
  width: number
  delay: number
  duration: number
  opacity: number
}

function makeClouds(count: number): Cloud[] {
  return Array.from({ length: count }, () => ({
    top: 4 + Math.random() * 55,
    height: 16 + Math.random() * 16,
    width: 28 + Math.random() * 26,
    delay: -Math.random() * 90,
    duration: 55 + Math.random() * 50,
    opacity: 0.14 + Math.random() * 0.12,
  }))
}

// Every particle rides in a "track" spanning its region, and only the
// track's transform animates (see room-fall/room-drift in index.css):
// the compositor moves pre-painted layers, the main thread stays idle.
// Chromium promotes an animated transform to its own layer by itself, so
// no `will-change` — that would pin a hundred tall layers in GPU memory.

function FallingParticles({ falling, count }: { falling: 'rain' | 'snow'; count: number }) {
  const particles = useMemo(() => makeParticles(count, falling), [falling, count])
  return (
    <>
      {particles.map((particle, index) =>
        falling === 'rain' ? (
          <span
            key={index}
            className="absolute top-0 h-full"
            style={{
              left: `${particle.left}%`,
              width: 1.5,
              animation: `room-fall ${particle.duration}s linear infinite`,
              animationDelay: `${particle.delay}s`,
            }}
          >
            <span
              className="block w-full"
              style={{
                height: '13%',
                background: 'linear-gradient(to bottom, rgb(205 225 255 / 0), rgb(205 225 255 / 0.55))',
                transform: 'rotate(13deg)',
                opacity: particle.opacity,
              }}
            />
          </span>
        ) : (
          <span
            key={index}
            className="absolute top-0 h-full"
            style={{
              left: `${particle.left}%`,
              width: 5,
              animation: `room-fall ${particle.duration}s linear infinite`,
              animationDelay: `${particle.delay}s`,
            }}
          >
            <span
              className="block size-full"
              style={{ animation: `room-sway ${particle.sway}s ease-in-out infinite`, animationDelay: `${particle.delay}s` }}
            >
              <span
                className="block rounded-full"
                style={{ width: 5, height: 5, background: 'rgb(255 255 255 / 0.9)', opacity: particle.opacity }}
              />
            </span>
          </span>
        ),
      )}
    </>
  )
}

function DriftingClouds({ count }: { count: number }) {
  const clouds = useMemo(() => makeClouds(count), [count])
  return (
    <>
      {clouds.map((cloud, index) => (
        <span
          key={index}
          className="absolute left-0 w-full"
          style={{
            top: `${cloud.top}%`,
            height: `${cloud.height}%`,
            animation: `room-drift ${cloud.duration}s linear infinite`,
            animationDelay: `${cloud.delay}s`,
          }}
        >
          <span
            className="block h-full rounded-full"
            style={{
              width: `${cloud.width}%`,
              background: 'rgb(222 230 240 / 0.9)',
              filter: 'blur(9px)',
              opacity: cloud.opacity,
            }}
          />
        </span>
      ))}
    </>
  )
}

function regionCount(area: WeatherRegion, kind: 'rain' | 'snow', fullScene: boolean): number {
  const density = (kind === 'rain' ? 3.6 : 2.2) * (fullScene ? 0.35 : 1)
  return Math.min(kind === 'rain' ? 110 : 70, Math.max(14, Math.round(((area.w * area.h) / 100) * density)))
}

/**
 * Ambient weather. On presets it lives inside the artwork's window
 * regions (behind the glass); custom wallpapers get a sparse full-scene
 * fall for the particle kinds only. Renders nothing when off (zero
 * cost) and hides under prefers-reduced-motion (.room-weather).
 */
export function WeatherLayer({ kind, regions }: { kind: WeatherKind; regions?: WeatherRegion[] }) {
  const fullScene = !regions || regions.length === 0
  if (fullScene && !FULL_SCENE_KINDS.includes(kind)) return null
  const areas = fullScene ? FULL_SCENE : regions

  return (
    <span aria-hidden className="room-weather pointer-events-none absolute inset-0">
      {areas.map((area, areaIndex) => (
        <span
          key={`${kind}-${areaIndex}`}
          className="absolute overflow-hidden"
          style={{ left: `${area.x}%`, top: `${area.y}%`, width: `${area.w}%`, height: `${area.h}%` }}
        >
          {(kind === 'rain' || kind === 'thunder') && (
            <FallingParticles falling="rain" count={Math.round(regionCount(area, 'rain', fullScene) * (kind === 'thunder' ? 1.3 : 1))} />
          )}
          {kind === 'snow' && <FallingParticles falling="snow" count={regionCount(area, 'snow', fullScene)} />}
          {kind === 'thunder' && (
            <span
              className="absolute inset-0"
              style={{
                background: 'rgb(225 235 255)',
                opacity: 0,
                animation: 'room-lightning 8s linear infinite',
                animationDelay: `${-(areaIndex * 2.7)}s`,
              }}
            />
          )}
          {kind === 'cloudy' && <DriftingClouds count={3} />}
          {kind === 'sunny' && (
            <span
              className="absolute inset-0"
              style={{
                background: 'radial-gradient(ellipse 70% 60% at 30% 20%, rgb(255 224 150 / 0.30), rgb(255 224 150 / 0) 70%)',
                animation: 'room-sunny 11s ease-in-out infinite',
              }}
            />
          )}
        </span>
      ))}
    </span>
  )
}
