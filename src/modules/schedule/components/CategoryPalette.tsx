import { Eraser } from 'lucide-react'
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
