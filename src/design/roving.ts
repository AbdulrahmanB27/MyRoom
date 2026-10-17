/**
 * Arrow keys through a group with one Tab stop (a radiogroup, a segmented
 * control): the index a key moves to from `from` — ←/↑ back and →/↓ on,
 * wrapping, Home/End to the ends — or undefined for any other key.
 */
export function rovingNext(key: string, from: number, count: number): number | undefined {
  if (count === 0) return undefined
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (from + 1) % count
    case 'ArrowLeft':
    case 'ArrowUp':
      return (from - 1 + count) % count
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return undefined
  }
}
