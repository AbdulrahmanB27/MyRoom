import { useMemo } from 'react'

export type WeatherKind = 'rain' | 'snow'

/** Region of the artwork (percent of the room area) weather falls in. */
export interface WeatherRegion {
  x: number
  y: number
  w: number
  h: number
}

const FULL_SCENE: WeatherRegion[] = [{ x: 0, y: 0, w: 100, h: 100 }]

interface Particle {
  left: number
  delay: number
  duration: number
  opacity: number
  sway: number
}

function makeParticles(count: number, kind: WeatherKind): Particle[] {
  return Array.from({ length: count }, () => ({
    left: Math.random() * 100,
    // Negative delays scatter particles mid-flight from the first frame.
    delay: -Math.random() * 16,
    duration: kind === 'rain' ? 0.9 + Math.random() * 0.9 : 7 + Math.random() * 9,
    opacity: kind === 'rain' ? 0.3 + Math.random() * 0.3 : 0.45 + Math.random() * 0.4,
    sway: 2.5 + Math.random() * 3.5,
  }))
}

/**
 * Ambient precipitation. On presets it falls inside the artwork's window
 * regions (rain behind the glass); custom wallpapers have no known
 * windows, so it becomes a gentle full-scene layer. Renders nothing at
 * all when weather is off (zero cost), and hides itself entirely under
 * prefers-reduced-motion (.room-weather in index.css).
 */
export function WeatherLayer({ kind, regions }: { kind: WeatherKind; regions?: WeatherRegion[] }) {
  const areas = regions && regions.length > 0 ? regions : FULL_SCENE
  const fullScene = areas === FULL_SCENE
  const particles = useMemo(
    () =>
      areas.map((area) => {
        // Density follows region area; the full scene stays deliberately sparse.
        const density = (kind === 'rain' ? 3.6 : 2.2) * (fullScene ? 0.35 : 1)
        const count = Math.min(kind === 'rain' ? 110 : 70, Math.max(14, Math.round(((area.w * area.h) / 100) * density)))
        return makeParticles(count, kind)
      }),
    [kind, areas, fullScene],
  )

  return (
    <span aria-hidden className="room-weather pointer-events-none absolute inset-0">
      {areas.map((area, areaIndex) => (
        <span
          key={areaIndex}
          className="absolute overflow-hidden"
          style={{ left: `${area.x}%`, top: `${area.y}%`, width: `${area.w}%`, height: `${area.h}%` }}
        >
          {particles[areaIndex].map((particle, index) =>
            kind === 'rain' ? (
              <span
                key={index}
                className="absolute"
                style={{
                  left: `${particle.left}%`,
                  top: '-14%',
                  width: 1.5,
                  height: '13%',
                  background: 'linear-gradient(to bottom, rgb(205 225 255 / 0), rgb(205 225 255 / 0.55))',
                  transform: 'rotate(13deg)',
                  opacity: particle.opacity,
                  animation: `room-fall ${particle.duration}s linear infinite`,
                  animationDelay: `${particle.delay}s`,
                }}
              />
            ) : (
              <span
                key={index}
                className="absolute rounded-full"
                style={{
                  left: `${particle.left}%`,
                  top: '-14%',
                  width: 5,
                  height: 5,
                  background: 'rgb(255 255 255 / 0.9)',
                  opacity: particle.opacity,
                  animation: `room-fall ${particle.duration}s linear infinite, room-sway ${particle.sway}s ease-in-out infinite`,
                  animationDelay: `${particle.delay}s, ${particle.delay}s`,
                }}
              />
            ),
          )}
        </span>
      ))}
    </span>
  )
}
