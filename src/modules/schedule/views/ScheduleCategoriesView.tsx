import { Archive, ArchiveRestore, Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, IconButton, Input, Panel, SectionHeader } from '@/design/components'
import { cn } from '@/design/cn'
import { useScheduleService } from '../hooks/useSchedule'
import { SCHEDULE_COLORS, type ScheduleCategory } from '../schema'

function ColorSwatches({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <span className="flex items-center gap-1" role="group" aria-label="Category color">
      {SCHEDULE_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`Color ${color}`}
          className={cn(
            'size-5 rounded-full transition-transform',
            value === color ? 'ring-2 ring-ink ring-offset-1 ring-offset-surface' : 'hover:scale-110',
          )}
          style={{ backgroundColor: color }}
          onClick={() => onChange(color)}
        />
      ))}
    </span>
  )
}

function CategoryRow({ category, onChanged }: { category: ScheduleCategory; onChanged: () => void }) {
  const service = useScheduleService()
  // A rename typed and not saved yet is kept, and comes back in the field.
  const [name, setName, clearName] = useDraftState(`schedule.category.${category.id}`, category.name)
  const isSleep = category.system === 'sleep'

  async function saveName() {
    if (!name.trim() || name.trim() === category.name) {
      clearName()
      return
    }
    await service.updateCategory(category.id, { name })
    clearName()
    onChanged()
  }

  return (
    <div className="flex flex-wrap items-center gap-3 py-2">
      <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
      <Input
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => void saveName()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
          // Escape abandons the rename (leaving would save it, on blur); the next one leaves.
          if (event.key === 'Escape' && name !== category.name) {
            event.preventDefault()
            setName(category.name)
          }
        }}
        aria-label={`Rename ${category.name}`}
        className="w-40"
        disabled={category.archived}
      />
      {!category.archived && (
        <ColorSwatches
          value={category.color}
          onChange={async (color) => {
            await service.updateCategory(category.id, { color })
            onChanged()
          }}
        />
      )}
      <span className="flex-1" />
      {isSleep ? (
        <span className="text-xs text-ink-soft/70">Built in — sleep times paint this</span>
      ) : category.archived ? (
        <IconButton
          label={`Restore ${category.name}`}
          onClick={async () => {
            await service.restoreCategory(category.id)
            onChanged()
          }}
        >
          <ArchiveRestore className="size-4" />
        </IconButton>
      ) : (
        <IconButton
          label={`Archive ${category.name}`}
          onClick={async () => {
            await service.archiveCategory(category.id)
            onChanged()
          }}
        >
          <Archive className="size-4" />
        </IconButton>
      )}
    </div>
  )
}

/** Manage the palette: rename, recolor, archive; history keeps its paint. */
export function ScheduleCategoriesView() {
  const service = useScheduleService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const categories = useAsyncValue(() => service.listCategories(true), [service, version])
  const [newName, setNewName, clearNewName] = useDraftState('schedule.new-category', '')
  const [flash, setFlash] = useState(false)

  if (!categories) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }

  const active = categories.filter((category) => !category.archived)
  const archived = categories.filter((category) => category.archived)

  async function add() {
    if (!newName.trim()) return
    clearNewName()
    await service.createCategory({ name: newName }).catch((error: unknown) => {
      setNewName((current) => (current.trim() ? current : newName))
      throw error
    })
    setFlash(true)
    setTimeout(() => setFlash(false), 1500)
    refresh()
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Categories"
        description="A few honest buckets beat many precise ones. Archived ones keep their history."
      />
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void add()
        }}
      >
        <Input
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          placeholder="New category (Gym, Uni, Reading…)"
          aria-label="New category name"
          autoComplete="off"
          className="min-w-56 flex-1 sm:max-w-xs"
        />
        <Button type="submit" variant="primary" disabled={!newName.trim()}>
          {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
          {flash ? 'Added' : 'Add'}
        </Button>
      </form>
      <Panel className="divide-y divide-line/60 p-4 pt-2">
        {active.map((category) => (
          <CategoryRow key={category.id} category={category} onChanged={refresh} />
        ))}
      </Panel>
      {archived.length > 0 && (
        <Panel className="divide-y divide-line/60 p-4 pt-2 opacity-80">
          <h3 className="pt-2 text-xs font-medium text-ink-soft">Archived</h3>
          {archived.map((category) => (
            <CategoryRow key={category.id} category={category} onChanged={refresh} />
          ))}
        </Panel>
      )}
    </div>
  )
}
