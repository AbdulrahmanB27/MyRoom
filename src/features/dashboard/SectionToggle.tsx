import { ChevronDown, ChevronRight } from 'lucide-react'

export function SectionToggle({ title, collapsed, disabled, onToggle }: {
  title: string
  collapsed: boolean
  disabled: boolean
  onToggle: () => void
}) {
  const Chevron = collapsed ? ChevronRight : ChevronDown
  return (
    <h2 className="min-w-0 text-base font-semibold">
      <button
        type="button"
        aria-expanded={!collapsed}
        disabled={disabled}
        className="flex min-h-6 items-center gap-1.5 rounded-control text-left text-ink hover:text-ink-soft pointer-coarse:min-h-11"
        onClick={onToggle}
      >
        {title}
        <Chevron aria-hidden className="size-4 shrink-0 text-ink-soft" />
      </button>
    </h2>
  )
}
