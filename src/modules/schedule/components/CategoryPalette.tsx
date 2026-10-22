import { Eraser } from 'lucide-react'
import type { ReactNode } from 'react'
import { Panel } from '@/design/components'
import { cn } from '@/design/cn'
import type { ScheduleCategory } from '../schema'

/** Brush picker: one chip per category plus the eraser. */
export function CategoryPalette({ categories, brush, onBrushChange }: {
  categories: ScheduleCategory[]
  brush: string | null
  onBrushChange: (brush: string | null) => void
}) {
  const chip = (active: boolean) =>
    cn(
      'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
      // A finger gets a taller target than the chip it sees.
      "pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2 pointer-coarse:before:content-['']",
      active ? 'border-line-strong bg-surface-2 text-ink' : 'border-line text-ink-soft hover:bg-surface-2/60',
    )
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Paint brush">
      {categories.map((category) => (
        <button
          key={category.id}
          type="button"
          className={chip(brush === category.id)}
          onClick={() => onBrushChange(category.id)}
          aria-pressed={brush === category.id}
          data-tip={`Paint hours as ${category.name}: click or drag`}
          data-tip-align="start"
        >
          <span className="size-2.5 rounded-full" style={{ backgroundColor: category.color }} />
          {category.name}
        </button>
      ))}
      <button
        type="button"
        className={chip(brush === null)}
        onClick={() => onBrushChange(null)}
        aria-pressed={brush === null}
        data-tip="Clear hours: click or drag"
        data-tip-align="start"
      >
        <Eraser className="size-3" />
        Erase
      </button>
    </div>
  )
}

/**
 * The palette in its panel. On a phone it sticks to the top of the page, so
 * the brush is in reach all the way down the 24 hours.
 */
export function BrushPanel({ hint, className, ...palette }: Parameters<typeof CategoryPalette>[0] & {
  /** A line under the chips; a finger is told to hold before it drags. */
  hint?: ReactNode
  className?: string
}) {
  return (
    <Panel className={cn('space-y-2 max-md:sticky max-md:top-0 max-md:z-10 max-md:p-3 md:space-y-3 md:p-4', className)}>
      <span className="block text-xs font-medium text-ink-soft">Paint with</span>
      <CategoryPalette {...palette} />
      {hint && <p className="text-xs text-ink-faint">{hint}</p>}
    </Panel>
  )
}
