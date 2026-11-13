import { useLayoutEffect, useState, type RefObject } from 'react'

/** The nearest ancestor that scrolls up and down (an overlay's body, the page). */
function scrollerOf(element: HTMLElement): HTMLElement {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) return parent
  }
  return document.scrollingElement as HTMLElement
}

/** The padding and borders between the element and the scroller's end: the room left below it. */
function below(element: HTMLElement, scroller: HTMLElement): number {
  let room = 0
  for (let parent = element.parentElement; parent && parent !== scroller; parent = parent.parentElement) {
    const style = getComputedStyle(parent)
    room += parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth)
  }
  return room
}

/**
 * A height that takes the element down to the bottom of the view it
 * scrolls in, below whatever stands above it — never under `min`. For a
 * page whose parts scroll on their own (a module's full view): it fills
 * the screen, and on one too short for `min` the page scrolls as a whole
 * instead. Measured before paint, and again as the window, the view or
 * anything above the element changes. undefined until measured.
 */
export function useFillHeight(ref: RefObject<HTMLElement | null>, min = 0): number | undefined {
  const [height, setHeight] = useState<number>()
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const scroller = scrollerOf(element)
    const measure = () => {
      const top = element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
      setHeight(Math.max(min, Math.floor(scroller.clientHeight - top - below(element, scroller))))
    }
    measure()
    // The view itself, and what it holds: a capture bar above that grows moves the element down.
    const observer = new ResizeObserver(measure)
    observer.observe(scroller)
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild)
    return () => observer.disconnect()
  }, [ref, min])
  return height
}
