import { Archive, ArchiveRestore, Check, Pause, Pencil, Play, X } from 'lucide-react'
import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useDraftedForm } from '@/core/drafts/useDraft'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { Button, Card, IconButton, Input, ReorderGrip, Tag, type ReorderItemProps } from '@/design/components'
import { useDragReorder } from '@/design/useDragReorder'
import { HabitForm } from '../components/HabitForm'
import { useHabitsService } from '../hooks/useHabitsService'
import type { Habit } from '../schema'

function HabitRow({ habit, onChanged, item, grip }: {
  habit: Habit
  onChanged: () => void
  /** In the list that is dragged into order: the row's part (useDragReorder's itemProps) and its grip. */
  item?: ReorderItemProps
  grip?: ReactNode
}) {
  const service = useHabitsService()
  const [editing, setEditing] = useState(false)
  const stored = useMemo(() => ({ name: habit.name, category: habit.category }), [habit.name, habit.category])
  const { draft, setDraft, discard, restored, save: saveDraft } = useDraftedForm('habits.habit', habit.id, stored)
  // An edit left half-done reopens with what was typed.
  if (restored && !editing) setEditing(true)
  const name = draft?.name ?? habit.name
  const category = draft?.category ?? habit.category

  async function save() {
    // A habit needs its name: until it has one, the edit stays open.
    if (!name.trim()) return
    await saveDraft((value) => service.updateHabit(habit.id, value))
    setEditing(false)
    onChanged()
  }

  function cancel() {
    discard()
    setEditing(false)
  }

  // Inside the row's fields Escape cancels the row (not the whole view) and Enter saves.
  function onFieldKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      cancel()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      void save()
    }
  }

  return (
    <Card {...item} className="flex items-center gap-3 p-3">
      {grip}
      <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: habit.color }} />
      {editing ? (
        <>
          <Input
            value={name}
            onChange={(event) => setDraft({ name: event.target.value, category })}
            onKeyDown={onFieldKey}
            aria-label="Habit name"
            className="flex-1"
          />
          <Input
            value={category}
            onChange={(event) => setDraft({ name, category: event.target.value })}
            onKeyDown={onFieldKey}
            placeholder="Category (optional)"
            aria-label="Habit category"
            className="w-36"
          />
          <IconButton label="Save changes" onClick={save}>
            <Check className="size-4" />
          </IconButton>
          <IconButton label="Cancel" onClick={cancel}>
            <X className="size-4" />
          </IconButton>
        </>
      ) : (
        <>
          <span className="flex-1 text-sm font-medium">
            {habit.name}
            {!habit.active && <span className="ml-2 text-xs text-ink-soft/70">(paused)</span>}
          </span>
          {habit.category && <Tag>{habit.category}</Tag>}
          {habit.archived ? (
            <IconButton
              label="Restore habit"
              onClick={async () => {
                await service.restoreHabit(habit.id)
                onChanged()
              }}
            >
              <ArchiveRestore className="size-4" />
            </IconButton>
          ) : (
            <>
              <IconButton label="Edit habit" onClick={() => setEditing(true)}>
                <Pencil className="size-4" />
              </IconButton>
              <IconButton
                label={habit.active ? 'Pause habit' : 'Resume habit'}
                onClick={async () => {
                  await service.updateHabit(habit.id, { active: !habit.active })
                  onChanged()
                }}
              >
                {habit.active ? <Pause className="size-4" /> : <Play className="size-4" />}
              </IconButton>
              <IconButton
                label="Archive habit"
                onClick={async () => {
                  await service.archiveHabit(habit.id)
                  onChanged()
                }}
              >
                <Archive className="size-4" />
              </IconButton>
            </>
          )}
        </>
      )}
    </Card>
  )
}

/** Manage what gets tracked — not daily entry. */
export function HabitsManageView() {
  const service = useHabitsService()
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  // Re-read in place: a change or a drop must not blink the list out.
  const all = useAsyncValue(() => service.listHabits(true), [service, version], { keepPrevious: true })
  const [showArchived, setShowArchived] = useState(false)

  const current = (all ?? []).filter((habit) => !habit.archived)
  const archived = (all ?? []).filter((habit) => habit.archived)
  const byId = new Map(current.map((habit) => [habit.id, habit]))
  // The order every list of habits follows — Today's checklist too.
  const { order, itemProps, handleProps } = useDragReorder({
    ids: current.map((habit) => habit.id),
    onReorder: async (ids) => {
      await service.reorderHabits(ids)
      refresh()
    },
  })

  return (
    <div className="space-y-5">
      <HabitForm
        onCreate={async (input) => {
          await service.createHabit(input)
          refresh()
        }}
      />
      <div className="space-y-2">
        {current.length === 0 && all !== undefined && (
          <p className="py-6 text-center text-sm text-ink-soft">
            Track only what matters. Add a habit above to start.
          </p>
        )}
        {order.map((id) => {
          const habit = byId.get(id)
          if (!habit) return null
          return (
            <HabitRow
              key={id}
              habit={habit}
              onChanged={refresh}
              item={itemProps(id)}
              grip={<ReorderGrip name={habit.name} className="-mx-1 h-7 w-5" {...handleProps(id)} />}
            />
          )
        })}
      </div>
      {archived.length > 0 && (
        <div className="space-y-2">
          <Button size="sm" variant="ghost" onClick={() => setShowArchived((v) => !v)}>
            {showArchived ? 'Hide archived' : `Archived (${archived.length})`}
          </Button>
          {showArchived && archived.map((habit) => <HabitRow key={habit.id} habit={habit} onChanged={refresh} />)}
        </div>
      )}
    </div>
  )
}
