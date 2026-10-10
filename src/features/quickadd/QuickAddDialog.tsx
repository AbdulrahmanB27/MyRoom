import { Check, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { registry } from '@/core/registry/registry'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { useModuleVisibility } from '@/core/settings/moduleVisibility'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, Input, Modal } from '@/design/components'
import { cn } from '@/design/cn'

/**
 * Global quick add: one line of text into any module that declares the
 * capability. Hub-only — standalone modules have their own capture bars.
 */
export function QuickAddDialog({ open, onClose, onAdded }: {
  open: boolean
  onClose: () => void
  onAdded: () => void
}) {
  const storage = useStorage()
  const hidden = useModuleVisibility((state) => state.hiddenModules)
  const targets = useMemo(
    () => registry.getAll().filter((module) => module.capabilities?.quickAdd && !hidden.includes(module.id)),
    [hidden],
  )
  const [targetId, setTargetId] = useState(targets[0]?.id ?? '')
  // Typed and not added yet: kept if the dialog closes.
  const [text, setText, clearText] = useDraftState('quick-add', '')
  const [flash, setFlash] = useState(false)
  const target = targets.find((module) => module.id === targetId) ?? targets[0]

  async function add() {
    if (!text.trim() || !target) return
    clearText()
    await target.capabilities!.quickAdd!.add(storage, text.trim()).catch((error: unknown) => {
      setText((current) => (current.trim() ? current : text))
      throw error
    })
    setFlash(true)
    setTimeout(() => setFlash(false), 1200)
    onAdded()
  }

  return (
    <Modal open={open} onClose={onClose} title="Quick add">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {targets.map((module) => (
            <button
              key={module.id}
              type="button"
              onClick={() => setTargetId(module.id)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-150',
                module.id === target?.id
                  ? 'border-transparent bg-ink text-canvas'
                  : 'border-line text-ink-soft hover:border-line-strong hover:text-ink',
              )}
            >
              <module.icon className="size-3.5" style={module.id === target?.id ? undefined : { color: module.accentColor }} />
              {module.name}
            </button>
          ))}
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void add()
          }}
        >
          <Input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={target?.capabilities?.quickAdd?.placeholder ?? 'Capture…'}
            aria-label="Quick add text"
            autoFocus
          />
          <Button type="submit" variant="primary" disabled={!text.trim()} className="shrink-0">
            {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
            {flash ? 'Added' : 'Add'}
          </Button>
        </form>
        <p className="text-xs text-ink-soft/80">One line is enough — add the details later in the module.</p>
      </div>
    </Modal>
  )
}
