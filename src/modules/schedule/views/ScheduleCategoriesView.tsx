import { Archive, ArchiveRestore, Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, ColorSwatches, IconButton, Input, LoadingState, Panel, SectionHeader } from '@/design/components'
import { showToast } from '@/design/toasts'
import { useScheduleService } from '../hooks/useSchedule'
import { SCHEDULE_COLORS, SCHEDULE_COLOR_NAMES, type ScheduleCategory } from '../schema'

const palette = [...SCHEDULE_COLORS]
const colorName = (color: string) => SCHEDULE_COLOR_NAMES[color.toLowerCase()] ?? 'This colour'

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
    // A phone puts the swatches on a line of their own, under the name and its action.
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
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
        className="min-w-0 flex-1 sm:w-40 sm:flex-none"
        disabled={category.archived}
      />
      {!category.archived && (
        <ColorSwatches
          colors={palette}
          value={category.color}
          label={`Colour of ${category.name}`}
          nameOf={colorName}
          onChange={async (color) => {
            await service.updateCategory(category.id, { color })
            onChanged()
          }}
          className="max-sm:order-last max-sm:w-full"
        />
      )}
      <span className="hidden flex-1 sm:block" />
      {isSleep ? (
        <span className="text-xs text-ink-faint">Built in — sleep times paint this</span>
      ) : category.archived ? (
        <IconButton
          label={`Restore ${category.name}`}
          tipAlign="end"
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
          tipAlign="end"
          onClick={async () => {
            await service.archiveCategory(category.id)
            onChanged()
            showToast({
              message: `Archived “${category.name}”`,
              action: {
                label: 'Undo',
                run: async () => {
                  await service.restoreCategory(category.id)
                  onChanged()
                },
              },
            })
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
  // Kept while a change reloads: the rows stay put, and so does the focused swatch.
  const categories = useAsyncValue(() => service.listCategories(true), [service, version], { keepPrevious: true })
  const [newName, setNewName, clearNewName] = useDraftState('schedule.new-category', '')
  const [flash, setFlash] = useState(false)

  if (!categories) return <LoadingState />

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
        className="flex items-center gap-2"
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
          className="min-w-0 flex-1 sm:max-w-xs"
        />
        <Button type="submit" variant="primary" disabled={!flash && !newName.trim()} done={flash}>
          {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
          {flash ? 'Added' : 'Add'}
        </Button>
      </form>
      <Panel className="divide-y divide-line/60 px-4 py-1.5">
        {active.map((category) => (
          <CategoryRow key={category.id} category={category} onChanged={refresh} />
        ))}
      </Panel>
      {archived.length > 0 && (
        <Panel className="divide-y divide-line/60 px-4 py-1.5">
          <h3 className="py-2 text-xs font-medium text-ink-soft">Archived</h3>
          {archived.map((category) => (
            <CategoryRow key={category.id} category={category} onChanged={refresh} />
          ))}
        </Panel>
      )}
    </div>
  )
}
