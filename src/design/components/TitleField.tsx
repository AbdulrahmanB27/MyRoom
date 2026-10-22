import { useLayoutEffect, useMemo, useRef, type ComponentProps, type KeyboardEvent } from 'react'
import { cn } from '../cn'
import { mergeRefs } from '../mergeRefs'
import { fieldFocus } from './field'

export interface TitleFieldProps extends Omit<ComponentProps<'textarea'>, 'rows' | 'size'> {
  /** Required: the title has no visible label ('Idea title'). */
  'aria-label': string
  /** 'lg' for an item page (an idea, a task), 'xl' for a poster (a goal, a quote). */
  size?: 'lg' | 'xl'
  align?: 'left' | 'center'
  /** Enter never adds a line; it calls this instead (save, or move on to the next field). */
  onEnter?: () => void
}

const sizes = {
  lg: 'text-xl sm:text-2xl',
  xl: 'text-2xl sm:text-3xl',
}

// Engines without `field-sizing: content` (Firefox) grow it by hand.
const sizesItself = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content')

function growToFit(field: HTMLTextAreaElement | null) {
  if (sizesItself || !field) return
  field.style.height = 'auto'
  field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
}

/**
 * A detail page's title, as a heading that can be edited: large and
 * semibold, no box until hovered or focused, growing line by line with its text
 * so a long captured thought shows whole. A title is one line of thought —
 * Enter and pasted line breaks never put a newline in it.
 */
export function TitleField({
  size = 'lg',
  align = 'left',
  onEnter,
  onKeyDown,
  onChange,
  className,
  ref,
  value,
  ...rest
}: TitleFieldProps) {
  const ownRef = useRef<HTMLTextAreaElement>(null)
  const setRefs = useMemo(() => mergeRefs(ownRef, ref), [ref])

  // On every value (a controlled field's draft restored, discarded) and every keystroke (an uncontrolled one).
  useLayoutEffect(() => growToFit(ownRef.current), [value])

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    onKeyDown?.(event)
    if (event.defaultPrevented || event.key !== 'Enter' || event.nativeEvent.isComposing) return
    // Ctrl/⌘+Enter is the app's save: leave it to the keyboard dispatcher.
    if (event.ctrlKey || event.metaKey) return
    event.preventDefault()
    if (!event.shiftKey && !event.altKey) onEnter?.()
  }

  return (
    <textarea
      ref={setRefs}
      rows={1}
      value={value}
      onKeyDown={handleKeyDown}
      onChange={(event) => {
        // A pasted paragraph becomes one line.
        if (/[\r\n]/.test(event.target.value)) event.target.value = event.target.value.replace(/\s*[\r\n]+\s*/g, ' ')
        onChange?.(event)
        growToFit(event.target)
      }}
      className={cn(
        // Bleeds 8px past the column each side, so the text lines up with the page while the box has room.
        '-mx-2 block w-[calc(100%+1rem)] resize-none overflow-hidden rounded-control border border-transparent bg-transparent',
        'px-2 py-1 font-display leading-snug font-semibold tracking-tight text-balance text-ink field-sizing-content',
        'placeholder:text-ink-faint transition-[border-color,box-shadow] duration-150 hover:border-line',
        fieldFocus,
        sizes[size],
        align === 'center' && 'text-center',
        className,
      )}
      {...rest}
    />
  )
}
