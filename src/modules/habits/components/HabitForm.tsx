import { Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, Input } from '@/design/components'
import { cn } from '@/design/cn'
import { comboAria, useShortcut } from '@/design/keyboard'
import { HABIT_COLORS } from '../schema'

/** Create a habit: name, optional category, a color. Nothing heavier. */
export function HabitForm({ onCreate }: {
  onCreate: (input: { name: string; category: string; color: string }) => Promise<void>
}) {
  // Typed and not added yet: kept if you leave.
  const [name, setName, clearName] = useDraftState('habits.new.name', '')
  const [category, setCategory, clearCategory] = useDraftState('habits.new.category', '')
  const [color, setColor] = useState<string>(HABIT_COLORS[0])
  const nameRef = useRef<HTMLInputElement>(null)
  useShortcut('n', () => nameRef.current?.focus(), { label: 'New habit', scope: 'view' })

  async function submit() {
    if (!name.trim()) return
    clearName()
    clearCategory()
    await onCreate({ name, category, color }).catch((error: unknown) => {
      setName((current) => (current.trim() ? current : name))
      setCategory((current) => (current.trim() ? current : category))
      throw error
    })
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <Input
        ref={nameRef}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="New habit — e.g. Morning run"
        aria-label="Habit name"
        aria-keyshortcuts={comboAria('n')}
        className="min-w-44 flex-1"
      />
      <Input
        value={category}
        onChange={(event) => setCategory(event.target.value)}
        placeholder="Category (optional)"
        aria-label="Habit category"
        className="w-40"
      />
      <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Habit color">
        {HABIT_COLORS.map((candidate) => (
          <button
            key={candidate}
            type="button"
            role="radio"
            aria-checked={color === candidate}
            aria-label={`Color ${candidate}`}
            onClick={() => setColor(candidate)}
            className={cn(
              'size-6 rounded-full border-2 transition-transform duration-150',
              color === candidate ? 'scale-110 border-ink' : 'border-transparent',
            )}
            style={{ backgroundColor: candidate }}
          />
        ))}
      </div>
      <Button type="submit" variant="primary" disabled={!name.trim()}>
        <Plus className="size-4" /> Add habit
      </Button>
    </form>
  )
}
