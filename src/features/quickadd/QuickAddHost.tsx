import { QuickAddDialog } from './QuickAddDialog'
import { useQuickAdd } from './quickAddStore'

/** Renders the hub's shared Quick add dialog; each hub shell mounts one. */
export function QuickAddHost({ preferredTarget }: { preferredTarget?: string }) {
  const open = useQuickAdd((state) => state.open)
  const hide = useQuickAdd((state) => state.hide)
  const markAdded = useQuickAdd((state) => state.markAdded)
  return <QuickAddDialog preferredTarget={preferredTarget} open={open} onClose={hide} onAdded={markAdded} />
}
