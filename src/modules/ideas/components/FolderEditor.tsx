import { useState } from 'react'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, ColorSwatches, Input } from '@/design/components'
import { FOLDER_COLORS } from '../schema'

const palette = FOLDER_COLORS.map((color) => color.value)
const colorName = (value: string) =>
  FOLDER_COLORS.find((color) => color.value.toLowerCase() === value.toLowerCase())?.name ?? value

export interface FolderEditorProps {
  /** Kept as a draft while typed, so a half-typed name survives leaving ('ideas.new-folder'). */
  draftKey: string
  name?: string
  /** The colour it starts on; none shows no swatch chosen until one is. */
  color?: string
  submitLabel: string
  onSubmit: (name: string, color: string | undefined) => Promise<void>
  onCancel: () => void
}

/**
 * A folder's name and colour, in place: making one ("New folder") or
 * changing one (Edit). Enter saves, Escape puts it away.
 */
export function FolderEditor({ draftKey, name = '', color, submitLabel, onSubmit, onCancel }: FolderEditorProps) {
  const [text, setText, clearText] = useDraftState(draftKey, name)
  const [chosen, setChosen] = useState(color ?? '')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!text.trim() || busy) return
    setBusy(true)
    try {
      await onSubmit(text, chosen || undefined)
      clearText()
    } finally {
      setBusy(false)
    }
  }

  function cancel() {
    clearText()
    onCancel()
  }

  return (
    <form
      className="space-y-3 rounded-panel border border-line bg-surface p-3"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        // Claimed: Escape puts the editor away, never the page with it.
        event.preventDefault()
        cancel()
      }}
    >
      <Input
        autoFocus
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Folder name"
        aria-label="Folder name"
        autoComplete="off"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ColorSwatches colors={palette} value={chosen} onChange={setChosen} label="Folder colour" nameOf={colorName} />
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={!text.trim() || busy}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  )
}
