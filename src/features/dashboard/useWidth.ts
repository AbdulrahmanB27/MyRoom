import { useLayoutEffect, useState, type RefObject } from 'react'

/**
 * An element's width, measured before the first paint and again whenever
 * it changes (0 until it is mounted). For a layout that must change its
 * order, not just its columns: a container query can rearrange what is
 * seen, but only the markup sets what is read and tabbed through first.
 */
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    setWidth(element.clientWidth)
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return width
}
