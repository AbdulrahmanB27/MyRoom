import { Folders } from 'lucide-react'
import { IconButton } from './IconButton'

/** Above a list: show it in its folders, or as one list. Lit in the module's accent while on. */
export function GroupToggle({ value, onChange, accent }: {
  value: boolean
  onChange: (grouped: boolean) => void
  /** The module's accent: 'var(--color-tasks)'. */
  accent: string
}) {
  return (
    <IconButton
      label="Group by folder"
      aria-pressed={value}
      active={value}
      accent={accent}
      tipAlign="end"
      onClick={() => onChange(!value)}
    >
      <Folders className="size-4" />
    </IconButton>
  )
}
