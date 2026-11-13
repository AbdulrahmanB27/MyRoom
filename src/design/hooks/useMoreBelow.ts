import { useEffect, useState, type RefObject } from 'react'

/**
 * Whether a scrolling element has more below what shows — for fading its
 * lower edge only while there is (a full view's lists and panels), so the
 * last row, scrolled into view, is never left faded. Follows its scrolling,
 * its size and its content's.
 */
export function useMoreBelow(ref: RefObject<HTMLElement | null>): boolean {
  const [more, setMore] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const update = () => setMore(element.scrollTop + element.clientHeight < element.scrollHeight - 1)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    for (const child of element.children) observer.observe(child)
    // Rows come and go (a tick, a capture): the content's size alone may not change the box's.
    const mutations = new MutationObserver(update)
    mutations.observe(element, { childList: true, subtree: true })
    element.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      mutations.disconnect()
      element.removeEventListener('scroll', update)
    }
  }, [ref])
  return more
}
