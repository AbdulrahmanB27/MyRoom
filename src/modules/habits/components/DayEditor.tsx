import { CalendarCheck, Check } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { celebrate } from '@/core/settings/celebrations'
import { useDraftedForm } from '@/core/drafts/useDraft'
import { formatDayLabel } from '@/core/utils/dates'
import {
  Button,
  DraftNotice,
  EmptyState,
  LoadingState,
  Panel,
  ProgressBar,
  ReorderGrip,
  SectionHeader,
  Textarea,
} from '@/design/components'
import { useUnsavedEscape } from '@/design/keyboard'
import { useDragReorder } from '@/design/useDragReorder'
import { useHabitsRevision, useHabitsService } from '../hooks/useHabitsService'
import { DayColorPicker } from './DayColorPicker'
import { HabitToggleRow } from './HabitToggleRow'

/**
 * Everything about one day in one place: habit check-offs, day color,
 * note. Today and past days share this — editing history is a
 * first-class flow. (Sleep lives in the Schedule module.) One header heads
 * it all: the day, how many of its habits are done, and a bar of it, as
 * Tasks' Today has.
 *
 * Ctrl+S saves the note; an unsaved one is kept as a draft. With
 * `onLeave` (a past day's page) Escape leaves too.
 */
export function DayEditor({ date, onLeave }: { date: string; onLeave?: () => void }) {
  const service = useHabitsService()
  const base = useModuleBasePath('habits')
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const revision = useHabitsRevision()
  // A refresh (a check-off, a saved note, a change elsewhere) keeps the editor mounted and focus where it was.
  const loaded = useAsyncValue(() => service.getDayOverview(date), [service, date, version, revision], {
    keepPrevious: true,
  })
  // …but a day that is no longer `date` (past midnight, before the new day
  // arrives) isn't shown: a check-off or a colour picked on it would land on
  // the new date, decided from the old day's state.
  const overview = loaded?.date === date ? loaded : undefined

  // The day's note; an unsaved one stays a draft if you leave. The form
  // follows the day that is loaded, so a note is never kept under another day.
  const shownDate = overview?.date
  const savedNote = overview?.dayLog?.note ?? ''
  const stored = useMemo(() => (shownDate ? { note: savedNote } : null), [shownDate, savedNote])
  const { draft, setDraft, dirty: noteDirty, restored, discard, save } = useDraftedForm('habits.note', shownDate, stored)
  const note = draft?.note ?? ''
  const [noteSaved, setNoteSaved] = useState(false)

  async function saveNote() {
    if (!noteDirty || !shownDate) return
    await save((value) => service.setNote(shownDate, value.note))
    refresh()
    setNoteSaved(true)
    setTimeout(() => setNoteSaved(false), 1500)
  }

  useUnsavedEscape({
    dirty: noteDirty,
    kept: true,
    onLeave,
    onSave: () => void saveNote(),
    saveLabel: 'Save note',
  })

  // The checklist is in your order: drag a habit where you want it, on any day — it moves everywhere.
  const rows = overview?.habits ?? []
  const rowById = new Map(rows.map((row) => [row.habit.id, row]))
  const { order, itemProps, handleProps } = useDragReorder({
    ids: rows.map((row) => row.habit.id),
    onReorder: async (ids) => {
      await service.reorderHabits(ids)
      refresh()
    },
  })

  const counted = overview && overview.totalCount > 0
  // The one header: the day, how many of its habits are done and a bar of it (Tasks' Today has the same).
  const header = (
    <div className="space-y-3">
      <SectionHeader
        title={formatDayLabel(date)}
        description={counted ? `${overview.doneCount} of ${overview.totalCount} done` : undefined}
      />
      {counted && (
        <div className="flex items-center gap-3">
          <ProgressBar
            value={overview.doneCount}
            max={overview.totalCount}
            accent="var(--color-habits)"
            label="Habits done"
            className="flex-1"
          />
          <span className="text-xs font-medium text-ink-soft tabular-nums">
            {Math.round((overview.doneCount / overview.totalCount) * 100)}%
          </span>
        </div>
      )}
    </div>
  )

  if (!overview) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingState />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {header}
      {overview.totalCount === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          accent="var(--color-habits)"
          title="No habits yet"
          description="Pick a few things worth doing every day, then check them off here."
          action={
            <Link to={`${base}/habits`} className="text-sm font-medium underline underline-offset-4">
              Add your first habit
            </Link>
          }
        />
      ) : (
        <div className="space-y-2">
          {order.map((id) => {
            const row = rowById.get(id)
            if (!row) return null
            const { habit, done } = row
            return (
              <HabitToggleRow
                key={id}
                habit={habit}
                done={done}
                item={itemProps(id)}
                // Quiet until the row is pointed at or focused: checking off is what this list is for.
                grip={
                  <ReorderGrip
                    name={habit.name}
                    data-tip-align="end"
                    className="mr-3 h-8 w-5 pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100"
                    {...handleProps(id)}
                  />
                }
                onToggle={async (origin) => {
                  const nowDone = await service.toggleHabit(habit.id, date)
                  if (nowDone) celebrate(origin)
                  refresh()
                }}
              />
            )
          })}
        </div>
      )}

      <Panel className="space-y-4">
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-soft">How was the day?</span>
          <DayColorPicker
            label="How was the day?"
            value={overview.dayLog?.dayColor}
            onChange={async (color) => {
              await service.setDayColor(date, color)
              refresh()
            }}
          />
        </div>
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-soft">Note</span>
          <Textarea
            value={note}
            onChange={(event) => setDraft({ note: event.target.value })}
            placeholder="One honest line about the day"
            aria-label="Note"
            rows={3}
          />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Button size="sm" variant="primary" disabled={!noteSaved && !noteDirty} done={noteSaved} onClick={saveNote}>
              {noteSaved && <Check className="size-4" />}
              {noteSaved ? 'Saved' : 'Save note'}
            </Button>
            <DraftNotice show={noteDirty} restored={restored} onDiscard={discard} />
          </div>
        </div>
      </Panel>
    </div>
  )
}
