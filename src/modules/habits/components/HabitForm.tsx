import { Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, ColorSwatches, Input } from '@/design/components'
import { comboAria, useShortcut } from '@/design/keyboard'
import { HABIT_COLORS, HABIT_COLOR_NAMES } from '../schema'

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
        className="w-full sm:w-auto sm:min-w-44 sm:flex-1"
      />
      <Input
        value={category}
        onChange={(event) => setCategory(event.target.value)}
        placeholder="Category (optional)"
        aria-label="Habit category"
        className="min-w-0 flex-1 sm:w-40 sm:flex-none"
      />
      <ColorSwatches
        colors={[...HABIT_COLORS]}
        value={color}
        onChange={setColor}
        label="Colour"
        nameOf={(candidate) => HABIT_COLOR_NAMES[candidate] ?? candidate}
        className="px-1"
      />
      <Button type="submit" variant="primary" disabled={!name.trim()}>
        <Plus className="size-4" /> Add habit
      </Button>
    </form>
  )
}
