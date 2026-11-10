import { Check, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, Input } from '@/design/components'
import { comboAria, useShortcut } from '@/design/keyboard'
import { useFolders, useIdeasService } from '../hooks/useIdeas'

/**
 * The signature interaction: type a thought, press Enter, it's saved.
 * Never make idea capture feel heavy. '#Folder name' in the line files it
 * (the service reads it); on a folder's page (`collectionId`) it files
 * there unless the line names another.
 */
export function QuickCapture({ collectionId, onCaptured }: { collectionId?: string; onCaptured: () => void }) {
  const service = useIdeasService()
  const folder = useFolders()?.find((one) => one.id === collectionId)
  // Typed and not captured yet: kept if you leave.
  const [text, setText, clearText] = useDraftState('ideas.capture', '')
  const [flash, setFlash] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useShortcut('n', () => inputRef.current?.focus(), { label: 'New idea', scope: 'view' })

  async function capture() {
    if (!text.trim()) return
    // Cleared at once: the next thought is often typed before this one is stored.
    clearText()
    await service.captureIdea({ text, collectionId: folder?.id }).catch((error: unknown) => {
      setText((current) => (current.trim() ? current : text))
      throw error
    })
    setFlash(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setFlash(false), 1500)
    onCaptured()
  }

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void capture()
      }}
    >
      <Input
        ref={inputRef}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={folder ? `Capture an idea into ${folder.name}` : 'Capture an idea'}
        aria-label="Capture an idea"
        aria-keyshortcuts={comboAria('n')}
        autoComplete="off"
      />
      {/* Done is no disabled button: the field has just been cleared, but this is a success. */}
      <Button type="submit" variant="primary" disabled={!flash && !text.trim()} done={flash} className="shrink-0">
        {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
        {flash ? 'Captured' : 'Capture'}
      </Button>
    </form>
  )
}
