import { useRef, type ComponentProps } from 'react'
import { cn, setsWidth } from '../cn'
import { fieldClass } from './field'

/**
 * A text field. `type="number"` fields select what they hold when they
 * take the focus — by Tab or by the first click — so typing replaces the
 * number (a 0 most often) instead of running on after it. A click in a
 * field that already has the focus places the caret as usual.
 */
export function Input({ className, onFocus, onMouseDown, onMouseUp, ...rest }: ComponentProps<'input'>) {
  // A press that is about to focus the field: its mouseup would put a caret over the selection.
  const focusingPress = useRef(false)
  const number = rest.type === 'number'
  return (
    <input
      className={cn(!setsWidth(className) && 'w-full', fieldClass, className)}
      onMouseDown={(event) => {
        focusingPress.current = number && document.activeElement !== event.currentTarget
        onMouseDown?.(event)
      }}
      onFocus={(event) => {
        if (number) event.currentTarget.select()
        onFocus?.(event)
      }}
      onMouseUp={(event) => {
        if (focusingPress.current) event.preventDefault()
        focusingPress.current = false
        onMouseUp?.(event)
      }}
      {...rest}
    />
  )
}
