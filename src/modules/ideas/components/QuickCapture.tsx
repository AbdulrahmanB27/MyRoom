import { Check, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button, Input } from '@/design/components'
import { comboAria, useShortcut } from '@/design/keyboard'
import { useIdeasService } from '../hooks/useIdeas'

/**
 * The signature interaction: type a thought, press Enter, it's saved.
 * Never make idea capture feel heavy.
 */
export function QuickCapture({ onCaptured }: { onCaptured: () => void }) {
  const service = useIdeasService()
  const [text, setText] = useState('')
  const [flash, setFlash] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useShortcut('n', () => inputRef.current?.focus(), { label: 'New idea', scope: 'view' })

  async function capture() {
    if (!text.trim()) return
    await service.captureIdea({ text })
    setText('')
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
        placeholder="Capture an idea — organize it later"
        aria-label="Capture an idea"
        aria-keyshortcuts={comboAria('n')}
        autoComplete="off"
      />
      <Button type="submit" variant="primary" disabled={!text.trim()} className="shrink-0">
        {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
        {flash ? 'Captured' : 'Capture'}
      </Button>
    </form>
  )
}
