import { useEffect, useState, type CSSProperties } from 'react'

export interface StageBox {
  left: number
  top: number
  width: number
  height: number
}

/**
 * Computes the "stage": the wallpaper's drawn box, sized to cover the
 * container while preserving the image aspect, centered, overflow
 * cropped. Hotspots are positioned in percent of the stage, so they stay
 * glued to the artwork at any window size — the geometry the whole room
 * (viewer and editor alike) shares.
 */
export function useRoomStage(aspect: number, frameRoom = false): {
  /** A callback ref for the element the stage covers. */
  containerRef: (element: HTMLDivElement | null) => void
  stage: StageBox | null
  stageStyle: CSSProperties | undefined
} {
  // Held in state, not a ref object: the container can appear after the
  // first render (the room's loading blank has none) or be replaced (back
  // from the editor), and the measuring must follow it.
  const [container, containerRef] = useState<HTMLDivElement | null>(null)
  const [stage, setStage] = useState<StageBox | null>(null)

  useEffect(() => {
    if (!container) return
    function measure() {
      if (!container) return
      const { clientWidth: w, clientHeight: h } = container
      if (w === 0 || h === 0) return
      // Baked rooms have scenery beyond their 16:9 picture. Reveal some of it on a tall or
      // ultrawide desktop to keep the outer objects visible, within the modelled walls.
      const width = frameRoom ? Math.max(h * 1.22, w / 1.55, Math.min(w, h * aspect)) : Math.max(w, h * aspect)
      const height = width / aspect
      setStage({ width, height, left: (w - width) / 2, top: (h - height) / 2 })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [container, aspect, frameRoom])

  const stageStyle: CSSProperties | undefined = stage
    ? { position: 'absolute', left: stage.left, top: stage.top, width: stage.width, height: stage.height }
    : undefined

  return { containerRef, stage, stageStyle }
}
