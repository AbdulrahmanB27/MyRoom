import { Search, X } from 'lucide-react'
import { useMemo, useRef, useState, type ComponentProps } from 'react'
import { cn } from '../cn'
import { mergeRefs } from '../mergeRefs'
import { fieldSurface } from './field'
import { IconButton } from './IconButton'

export interface SearchInputProps extends ComponentProps<'input'> {
  /**
   * Called after the clear button empties the field. Optional: clearing
   * already fires `onChange` with an empty value, as if the text had been
   * deleted — pass this only for more (resetting filters with the search).
   */
  onClear?: () => void
}

/**
 * A search field; `ref` reaches the input (a shortcut focuses it). With text
 * in it, a clear button sits at its end — the browser's own (a blue ×) is hidden.
 */
export function SearchInput({ className, onClear, ref, value, onChange, disabled, ...rest }: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const setRefs = useMemo(() => mergeRefs(inputRef, ref), [ref])
  // Uncontrolled fields (no `value`) are followed as they're typed in.
  const [typed, setTyped] = useState(false)
  const hasText = value !== undefined ? String(value) !== '' : typed

  function clear() {
    const input = inputRef.current
    if (!input) return
    // Through the native setter and an input event, so React's onChange sees a
    // real change — every caller's own handler clears its state, unchanged.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, '')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.focus()
    onClear?.()
  }

  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
      <input
        ref={setRefs}
        type="search"
        value={value}
        disabled={disabled}
        onChange={(event) => {
          setTyped(event.target.value !== '')
          onChange?.(event)
        }}
        className={cn(
          fieldSurface,
          'w-full py-2 pr-9 pl-9 pointer-coarse:pr-11 [&::-webkit-search-cancel-button]:appearance-none',
        )}
        {...rest}
      />
      {hasText && !disabled && (
        <IconButton
          size="sm"
          label="Clear search"
          tipAlign="end"
          onClick={clear}
          className="absolute top-1/2 right-[3px] -translate-y-1/2"
        >
          <X className="size-4" />
        </IconButton>
      )}
    </div>
  )
}
