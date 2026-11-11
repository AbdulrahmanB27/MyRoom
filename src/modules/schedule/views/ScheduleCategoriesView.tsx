import { Archive, ArchiveRestore, Check, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useDraftState } from '@/core/drafts/useDraft'
import { Button, ColorSwatches, IconButton, Input, LoadingState, Panel } from '@/design/components'
import { cn } from '@/design/cn'
import { confirmAction, showNotice } from '@/design/dialogs'
import { showToast } from '@/design/toasts'
import { useScheduleService } from '../hooks/useSchedule'
import { SCHEDULE_COLORS, SCHEDULE_COLOR_NAMES, type ScheduleCategory } from '../schema'

const palette = [...SCHEDULE_COLORS]
const colorName = (color: string) => SCHEDULE_COLOR_NAMES[color.toLowerCase()] ?? 'This colour'
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function CategoryRow({ category, onChanged }: { category: ScheduleCategory; onChanged: () => void }) {
  const service = useScheduleService()
  // A rename typed and not saved yet is kept, and comes back in the field.
  const [name, setName, clearName] = useDraftState(`schedule.category.${category.id}`, category.name)
  const isSleep = category.system === 'sleep'
  // The palette opens from the row's colour, so the list stays a calm column of names.
  const [picking, setPicking] = useState(false)
  const swatchesId = `schedule-colours-${category.id}`

  async function saveName() {
    if (!name.trim() || name.trim() === category.name) {
      clearName()
      return
    }
    await service.updateCategory(category.id, { name })
    clearName()
    onChanged()
  }

  // Gone for good, asked once and saying which hours it empties; Archive is the way to keep them coloured.
  async function remove() {
    const { hours, days, idealHours } = await service.categoryUsage(category.id)
    const held = [
      hours > 0 && `${count(hours, 'hour', 'hours')} on ${count(days, 'day', 'days')}`,
      idealHours > 0 && `${count(idealHours, 'hour', 'hours')} in your ideal days`,
    ].filter(Boolean)
    const go = hours + idealHours === 1 ? 'goes' : 'go'
    const emptied =
      held.length > 0 ? `Its ${held.join(' and ')} ${go} back to empty — Archive keeps them in its colour. ` : ''
    const yes = await confirmAction({
      title: `Delete “${category.name}”?`,
      message: `${emptied}This can't be undone.`,
      confirmLabel: 'Delete',
      tone: 'danger',
    })
    if (!yes) return
    try {
      await service.deleteCategory(category.id)
    } catch {
      // Cut short (the companion away, a write refused): the category stays, some hours may be cleared.
      onChanged()
      await showNotice(
        `Couldn't delete “${category.name}”`,
        'Some of its hours may already be empty. Try Delete again to finish.',
      )
      return
    }
    clearName() // a rename left unsaved goes with it
    onChanged()
  }

  return (
    // Open, the swatches take a line of their own under the name; they close when focus leaves the row.
    <div
      className="flex flex-wrap items-center gap-x-2 gap-y-2 py-2"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPicking(false)
      }}
    >
      {category.archived ? (
        <span className="flex size-8 shrink-0 items-center justify-center">
          <span className="size-3.5 rounded-full" style={{ backgroundColor: category.color }} />
        </span>
      ) : (
        <button
          type="button"
          aria-expanded={picking}
          aria-controls={swatchesId}
          aria-label={`Colour of ${category.name}: ${colorName(category.color)}`}
          data-tip={picking ? undefined : 'Change colour'}
          data-tip-align="start"
          onClick={() => setPicking((open) => !open)}
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-control transition-colors duration-150 hover:bg-surface-2 pointer-coarse:size-10',
            picking && 'bg-surface-2',
          )}
        >
          <span className="size-3.5 rounded-full" style={{ backgroundColor: category.color }} />
        </button>
      )}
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
      <span className="hidden flex-1 sm:block" />
      {isSleep ? (
        // A phone gives the note a line of its own, under the name.
        <span className="text-xs text-ink-faint max-sm:order-last max-sm:w-full max-sm:pl-12">
          Built in — sleep times paint this
        </span>
      ) : category.archived ? (
        <IconButton
          size="sm"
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
          size="sm"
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
      {!isSleep && (
        <IconButton
          size="sm"
          tone="danger"
          label={`Delete ${category.name}`}
          tipAlign="end"
          onClick={() => void remove()}
        >
          <Trash2 className="size-4" />
        </IconButton>
      )}
      {picking && (
        <div id={swatchesId} className="w-full pb-1 pl-10 pointer-coarse:pl-12">
          <ColorSwatches
            colors={palette}
            value={category.color}
            label={`Colour of ${category.name}`}
            nameOf={colorName}
            onChange={async (color) => {
              await service.updateCategory(category.id, { color })
              onChanged()
            }}
          />
        </div>
      )}
    </div>
  )
}

/** Manage the palette: rename, recolor, archive (history keeps its paint) or delete (its hours empty). */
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
    <div className="space-y-6">
      {/* The tab names the page: it opens on the way to add one. */}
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
          placeholder="New category — Gym, Uni, Reading…"
          aria-label="New category name"
          autoComplete="off"
          className="min-w-0 flex-1 sm:max-w-xs"
        />
        <Button type="submit" variant="primary" disabled={!flash && !newName.trim()} done={flash}>
          {flash ? <Check className="size-4" /> : <Plus className="size-4" />}
          {flash ? 'Added' : 'Add'}
        </Button>
      </form>
      <Panel className="divide-y divide-line px-4 py-1">
        {active.map((category) => (
          <CategoryRow key={category.id} category={category} onChanged={refresh} />
        ))}
      </Panel>
      {archived.length > 0 && (
        <section aria-labelledby="schedule-archived" className="space-y-2">
          <h2 id="schedule-archived" className="text-sm font-semibold text-ink">
            Archived <span className="font-normal text-ink-faint">· their hours keep their colour</span>
          </h2>
          <Panel className="divide-y divide-line px-4 py-1">
            {archived.map((category) => (
              <CategoryRow key={category.id} category={category} onChanged={refresh} />
            ))}
          </Panel>
        </section>
      )}
    </div>
  )
}
