import { Archive, ArchiveRestore, CalendarCheck, Check, Pause, Pencil, Play, Trash2, X } from 'lucide-react'
import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { clearDraft } from '@/core/drafts/draftStore'
import { useDraftedForm } from '@/core/drafts/useDraft'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import {
  Button,
  EmptyState,
  IconButton,
  Input,
  LoadingState,
  ReorderGrip,
  type ReorderItemProps,
} from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { showToast } from '@/design/toasts'
import { cn } from '@/design/cn'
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

  // Gone for good with its check-ins, asked once and saying how many; Archive is the way to keep them.
  async function remove() {
    const checkIns = await service.countCheckIns(habit.id)
    const counted = checkIns === 1 ? 'Its 1 check-in goes' : `Its ${checkIns} check-ins go`
    const history = checkIns > 0 ? `${counted} with it — Archive keeps them. ` : ''
    const yes = await confirmAction({
      title: `Delete “${habit.name}”?`,
      message: `${history}This can't be undone.`,
      confirmLabel: 'Delete',
      tone: 'danger',
    })
    if (!yes) return
    await service.deleteHabit(habit.id)
    clearDraft(`habits.habit.${habit.id}`) // a rename left unsaved goes with it
    onChanged()
  }

  const meta = [habit.category, !habit.active && 'Paused'].filter(Boolean).join(' · ')

  const deleteButton = (
    <IconButton size="sm" tone="danger" label="Delete habit" tipAlign="end" onClick={() => void remove()}>
      <Trash2 className="size-4" />
    </IconButton>
  )

  return (
    // The list row every module shares: flat, its parts on one line, the actions at the right.
    <div {...item} className="flex items-center gap-3 rounded-panel border border-line bg-surface px-4 py-3">
      {grip}
      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: habit.color }} />
      {editing ? (
        <>
          <span className="flex min-w-0 flex-1 flex-wrap gap-2">
            <Input
              value={name}
              onChange={(event) => setDraft({ name: event.target.value, category })}
              onKeyDown={onFieldKey}
              aria-label="Habit name"
              className="min-w-36 flex-1"
            />
            <Input
              value={category}
              onChange={(event) => setDraft({ name, category: event.target.value })}
              onKeyDown={onFieldKey}
              placeholder="Category (optional)"
              aria-label="Habit category"
              className="min-w-36 flex-1 sm:w-40 sm:flex-none"
            />
          </span>
          <span className="-my-1 flex shrink-0 items-center gap-1">
            <IconButton size="sm" label="Save changes" onClick={save}>
              <Check className="size-4" />
            </IconButton>
            <IconButton size="sm" label="Cancel" tipAlign="end" onClick={cancel}>
              <X className="size-4" />
            </IconButton>
          </span>
        </>
      ) : (
        <>
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className={cn('min-w-0 text-sm font-medium break-words', !habit.active && 'text-ink-soft')}>
              {habit.name}
            </span>
            {meta && <span className="text-xs text-ink-faint">{meta}</span>}
          </span>
          <span className="-my-1 flex shrink-0 items-center gap-1">
            {habit.archived ? (
              <>
                <IconButton
                  size="sm"
                  label="Restore habit"
                  tipAlign="end"
                  onClick={async () => {
                    await service.restoreHabit(habit.id)
                    onChanged()
                  }}
                >
                  <ArchiveRestore className="size-4" />
                </IconButton>
                {deleteButton}
              </>
            ) : (
              <>
                <IconButton size="sm" label="Edit habit" onClick={() => setEditing(true)}>
                  <Pencil className="size-4" />
                </IconButton>
                <IconButton
                  size="sm"
                  label={habit.active ? 'Pause habit' : 'Resume habit'}
                  onClick={async () => {
                    await service.updateHabit(habit.id, { active: !habit.active })
                    onChanged()
                  }}
                >
                  {habit.active ? <Pause className="size-4" /> : <Play className="size-4" />}
                </IconButton>
                <IconButton
                  size="sm"
                  label="Archive habit"
                  tipAlign="end"
                  onClick={async () => {
                    await service.archiveHabit(habit.id)
                    onChanged()
                    // Off the list at once; the toast is the way back.
                    showToast({
                      message: `Archived “${habit.name}”`,
                      action: {
                        label: 'Undo',
                        run: () => service.restoreHabit(habit.id).then(onChanged),
                      },
                    })
                  }}
                >
                  <Archive className="size-4" />
                </IconButton>
                {deleteButton}
              </>
            )}
          </span>
        </>
      )}
    </div>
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
    <div className="space-y-6">
      <HabitForm
        onCreate={async (input) => {
          await service.createHabit(input)
          refresh()
        }}
      />
      {all === undefined && <LoadingState />}
      {all !== undefined && current.length === 0 && (
        <EmptyState
          icon={CalendarCheck}
          accent="var(--color-habits)"
          title="No habits yet"
          description="Track only what matters. Add a habit above to start."
        />
      )}
      {current.length > 0 && (
        <div className="space-y-2">
          {order.map((id) => {
            const habit = byId.get(id)
            if (!habit) return null
            return (
              <HabitRow
                key={id}
                habit={habit}
                onChanged={refresh}
                item={itemProps(id)}
                grip={<ReorderGrip name={habit.name} className="-ml-1.5 h-7 w-5" {...handleProps(id)} />}
              />
            )
          })}
        </div>
      )}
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
