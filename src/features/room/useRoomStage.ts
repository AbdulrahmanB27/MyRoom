import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'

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
export function useRoomStage(aspect: number): {
  containerRef: RefObject<HTMLDivElement | null>
  stage: StageBox | null
  stageStyle: CSSProperties | undefined
} {
  const containerRef = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<StageBox | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    function measure() {
      if (!container) return
      const { clientWidth: w, clientHeight: h } = container
      if (w === 0 || h === 0) return
      const width = Math.max(w, h * aspect)
      const height = width / aspect
      setStage({ width, height, left: (w - width) / 2, top: (h - height) / 2 })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [aspect])

  const stageStyle: CSSProperties | undefined = stage
    ? { position: 'absolute', left: stage.left, top: stage.top, width: stage.width, height: stage.height }
    : undefined

  return { containerRef, stage, stageStyle }
}
