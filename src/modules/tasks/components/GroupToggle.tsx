import { Folders } from 'lucide-react'
import { IconButton } from '@/design/components'

/** Above a list: show it in its folders, or as one list. Lit in the Tasks accent while on. */
export function GroupToggle({ value, onChange }: { value: boolean; onChange: (grouped: boolean) => void }) {
  return (
    <IconButton
      label="Group by folder"
      aria-pressed={value}
      active={value}
      accent="var(--color-tasks)"
      tipAlign="end"
      onClick={() => onChange(!value)}
    >
      <Folders className="size-4" />
    </IconButton>
  )
}
