import { useEffect, useMemo, useState } from 'react'
import { HOST_READY_EVENT, hasHost, tellHost } from '@/core/desktop/host'
import { useThemeStore } from '@/core/theme/themeStore'
import { ROOM_AMBIENCE, artColours, artToSample, taskbarLook, type ArtColours } from './taskbarLook'
import type { ClearGlass, RoomConfig } from './roomConfig'

/** How small the art is drawn to be read: enough for its colours, nothing like its size. */
const SAMPLE_WIDTH = 64

/**
 * Read a picture's or a video's colours: decoded on its own, drawn small
 * onto a canvas (a video's first frame), its pixels handed to
 * `artColours`. Art that can't be read gives the room's own ambience.
 */
async function sampleArt(src: string, kind: 'image' | 'video'): Promise<ArtColours> {
  try {
    const media = kind === 'video' ? await videoFrame(src) : await picture(src)
    const width = SAMPLE_WIDTH
    const height = Math.max(1, Math.round((SAMPLE_WIDTH * media.height) / media.width))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return ROOM_AMBIENCE
    context.drawImage(media.source, 0, 0, width, height)
    media.release()
    return artColours(context.getImageData(0, 0, width, height).data, width, height)
  } catch {
    return ROOM_AMBIENCE
  }
}

interface Drawable {
  source: CanvasImageSource
  width: number
  height: number
  release: () => void
}

async function picture(src: string): Promise<Drawable> {
  const image = new Image()
  image.src = src
  await image.decode()
  if (!image.naturalWidth) throw new Error('no picture')
  return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => image.removeAttribute('src') }
}

function videoFrame(src: string): Promise<Drawable> {
  const video = document.createElement('video')
  video.muted = true
  video.preload = 'auto'
  return new Promise((resolve, reject) => {
    video.addEventListener('error', () => reject(new Error('no video')), { once: true })
    video.addEventListener(
      'loadeddata',
      () =>
        resolve({
          source: video,
          width: video.videoWidth,
          height: video.videoHeight,
          release: () => {
            video.removeAttribute('src')
            video.load()
          },
        }),
      { once: true },
    )
    video.src = src
  })
}

/**
 * Tell the desktop app the room's look, for the taskbar and Start menu
 * (taskbarLook.ts; the app writes it for the MyRoom Windhawk mods when
 * the tray's Match the taskbar to the room is on). Sent when the look
 * changes and again whenever the app says it is listening; every
 * monitor's layer sends the same, and the app keeps one. Anywhere but a
 * desktop wallpaper layer it does nothing at all — no art is read.
 */
export function useTaskbarLook(config: RoomConfig | null, clear: boolean, glass: ClearGlass): void {
  const themeMode = useThemeStore((state) => state.mode)
  const appliedTheme = useThemeStore((state) => state.applied)
  const [host, setHost] = useState(hasHost)
  // Bumped each time the app (re)adds its binding: it may have missed what was said.
  const [hostReady, setHostReady] = useState(0)
  const [sampled, setSampled] = useState<ReadonlyMap<string, ArtColours>>(() => new Map())

  useEffect(() => {
    const ready = () => {
      setHost(true)
      setHostReady((count) => count + 1)
    }
    window.addEventListener(HOST_READY_EVENT, ready)
    return () => window.removeEventListener(HOST_READY_EVENT, ready)
  }, [])

  // The pictures this room's look is read from — a custom room's, by src
  // (data URLs: compared by identity, never joined into a key).
  const wanted = useMemo(() => (host && config ? artToSample(config, clear) : []), [host, config, clear])
  useEffect(() => {
    const missing = wanted.filter((art) => !sampled.has(art.src))
    if (missing.length === 0) return
    let cancelled = false
    void (async () => {
      const read = new Map<string, ArtColours>()
      // One at a time: each is the whole picture or video decoded again.
      for (const art of missing) {
        read.set(art.src, await sampleArt(art.src, art.kind))
        if (cancelled) return
      }
      // Only what the room still shows is kept: an old picture's colours would hold its data URL.
      setSampled((previous) => {
        const next = new Map<string, ArtColours>()
        for (const art of wanted) {
          const colours = read.get(art.src) ?? previous.get(art.src)
          if (colours) next.set(art.src, colours)
        }
        return next
      })
    })()
    return () => {
      cancelled = true
    }
  }, [wanted, sampled])

  const look = host && config ? taskbarLook({ config, clear, glass, themeMode, appliedTheme }, sampled) : null
  const said = look && JSON.stringify(look)
  useEffect(() => {
    if (said) tellHost({ myroom: 'look', look: JSON.parse(said) as unknown })
  }, [said, hostReady])
}
