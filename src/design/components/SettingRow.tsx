import type { ReactNode } from 'react'
import { cn } from '../cn'

export interface SettingRowProps {
  label: ReactNode
  description?: ReactNode
  /** The control: a Select, a Switch, a Button, a group of fields. */
  children: ReactNode
  /** The control's id, so the label names it (`as="div"` rows). */
  htmlFor?: string
  /**
   * 'label' makes the whole row a <label>, so a click anywhere on it reaches
   * the control — for a Switch. The control then stays beside the text on
   * phones too. 'div' (default) stacks the control under the text on phones.
   */
  as?: 'div' | 'label'
  className?: string
}

/**
 * One setting: what it is on the left, its control on the right — aligned
 * right and centred however long the description runs.
 */
export function SettingRow({ label, description, children, htmlFor, as = 'div', className }: SettingRowProps) {
  const text = (
    <span className="min-w-0">
      {htmlFor && as === 'div' ? (
        <label htmlFor={htmlFor} className="block text-sm text-ink">
          {label}
        </label>
      ) : (
        <span className="block text-sm text-ink">{label}</span>
      )}
      {description && <span className="mt-0.5 block text-xs text-ink-soft">{description}</span>}
    </span>
  )
  if (as === 'label') {
    return (
      <label className={cn('grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 py-2.5', className)}>
        {text}
        <span className="flex items-center justify-self-end">{children}</span>
      </label>
    )
  }
  return (
    <div className={cn('grid grid-cols-1 gap-x-6 gap-y-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center', className)}>
      {text}
      <span className="flex items-center justify-self-start sm:justify-self-end">{children}</span>
    </div>
  )
}
