import { ChevronDown } from 'lucide-react'
import { Children, isValidElement, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cn } from '../cn'
import { fieldFocus } from './field'

/**
 * Custom dropdown with the native-select API surface (value, onChange
 * with event.target.value, <option> children) but NO native <select>
 * element: a native select's open list is the browser's own, which can't
 * be styled to match, and it once hard-crashed an embedded Chromium the
 * room ran in (tasks/lessons.md). Never reintroduce a raw <select>.
 */

export interface SelectChangeEvent {
  target: { value: string }
}

export interface SelectProps {
  value?: string | number
  onChange?: (event: SelectChangeEvent) => void
  disabled?: boolean
  className?: string
  'aria-label'?: string
  children?: ReactNode
  /** 'dark' blends into the room's dark chrome (editor over the wallpaper). */
  tone?: 'light' | 'dark'
}

interface Option {
  value: string
  label: string
}

function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children)
  return ''
}

function collectOptions(children: ReactNode): Option[] {
  const options: Option[] = []
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return
    if (child.type === 'option') {
      const props = child.props as { value?: string | number; children?: ReactNode }
      const label = textOf(props.children).trim()
      options.push({ value: String(props.value ?? label), label })
    } else {
      const nested = (child.props as { children?: ReactNode }).children
      if (nested) options.push(...collectOptions(nested))
    }
  })
  return options
}

export function Select({ value, onChange, disabled, className, 'aria-label': ariaLabel, children, tone = 'light' }: SelectProps) {
  const options = collectOptions(children)
  const current = options.find((option) => option.value === String(value ?? '')) ?? options[0]
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLSpanElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const listboxId = useId()

  function openList() {
    if (disabled || options.length === 0) return
    const index = Math.max(0, options.findIndex((option) => option.value === current?.value))
    setActive(index)
    setOpen(true)
  }

  function choose(index: number) {
    const option = options[index]
    setOpen(false)
    if (option && option.value !== String(value ?? '')) onChange?.({ target: { value: option.value } })
  }

  // Outside click closes; the list scrolls its active row into view.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])
  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  function onKeyDown(event: React.KeyboardEvent) {
    if (disabled) return
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault()
        openList()
      }
      return
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActive((index) => Math.min(index + 1, options.length - 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive((index) => Math.max(index - 1, 0))
        break
      case 'Home':
        event.preventDefault()
        setActive(0)
        break
      case 'End':
        event.preventDefault()
        setActive(options.length - 1)
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        choose(active)
        break
      case 'Escape':
        // Claimed: the app's Escape ladder must not also close the dialog or overlay around us.
        event.preventDefault()
        setOpen(false)
        break
      case 'Tab':
        setOpen(false)
        break
    }
  }

  return (
    <span ref={rootRef} className={cn('relative inline-block', className)} onKeyDown={onKeyDown}>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        className={cn(
          'flex w-full items-center justify-between gap-1.5',
          'rounded-control border px-2.5 py-2 text-sm transition-[border-color,box-shadow] duration-150',
          'disabled:cursor-not-allowed',
          tone === 'dark'
            ? cn(
                // The room's chrome is night in either theme: a white halo, a dimmer well when disabled.
                'border-white/15 bg-black/35 text-room-ink',
                'focus-visible:border-white/60 focus-visible:ring-3 focus-visible:ring-white/15 focus-visible:outline-none',
                'disabled:bg-white/5 disabled:text-room-ink/55',
              )
            : cn('border-line bg-surface text-ink', fieldFocus, 'disabled:bg-surface-2 disabled:text-ink-soft'),
          className,
        )}
      >
        <span className="truncate">{current?.label ?? ''}</span>
        <ChevronDown className={cn('size-3.5 shrink-0 opacity-60 transition-transform duration-150', open && 'rotate-180')} />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={cn(
            'absolute top-full left-0 z-50 mt-1 max-h-64 min-w-full overflow-y-auto rounded-control border py-1 text-sm shadow-lift',
            tone === 'dark' ? 'border-white/10 bg-[#262029] text-room-ink' : 'border-line bg-surface text-ink',
          )}
        >
          {options.map((option, index) => (
            <li
              key={`${option.value}-${index}`}
              role="option"
              aria-selected={option.value === current?.value}
              onPointerDown={(event) => {
                event.preventDefault()
                choose(index)
              }}
              onMouseEnter={() => setActive(index)}
              className={cn(
                'cursor-pointer px-2.5 py-1.5 whitespace-nowrap',
                index === active && (tone === 'dark' ? 'bg-white/10' : 'bg-surface-2'),
                option.value === current?.value && 'font-semibold',
              )}
            >
              {option.label || ' '}
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}
