import { CalendarCheck, Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { celebrate } from '@/core/settings/celebrations'
import { Button, EmptyState, Panel, SectionHeader, Textarea, UnsavedNotice } from '@/design/components'
import { keepTyped } from '@/core/utils/drafts'
import { useUnsavedEscape } from '@/design/keyboard'
import { useHabitsService } from '../hooks/useHabitsService'
import { DayColorPicker } from './DayColorPicker'
import { HabitToggleRow } from './HabitToggleRow'

/**
 * Everything about one day in one place: habit check-offs, day color,
 * note. Today and past days share this — editing history is a
 * first-class flow. (Sleep lives in the Schedule module.)
 *
 * Ctrl+S saves the note. With `onLeave` (a past day's page) Escape
 * leaves too — guarding an unsaved note.
 */
export function DayEditor({ date, onLeave }: { date: string; onLeave?: () => void }) {
  const service = useHabitsService()
  const base = useModuleBasePath('habits')
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  // A refresh (a check-off, a saved note) keeps the editor mounted and focus where it was.
  const overview = useAsyncValue(() => service.getDayOverview(date), [service, date, version], { keepPrevious: true })

  const [note, setNote] = useState('')
  const [noteSaved, setNoteSaved] = useState(false)
  // What the last save sent: its reload keeps anything typed since (keepTyped).
  const sent = useRef<string>(undefined)
  useEffect(() => {
    const snapshot = sent.current
    sent.current = undefined
    setNote((current) => keepTyped(current, snapshot, overview?.dayLog?.note ?? ''))
  }, [overview?.dayLog?.note])

  const noteDirty = overview !== undefined && note !== (overview.dayLog?.note ?? '')

  async function saveNote() {
    if (!noteDirty) return
    sent.current = note
    await service.setNote(date, note)
    refresh()
    setNoteSaved(true)
    setTimeout(() => setNoteSaved(false), 1500)
  }

  const confirming = useUnsavedEscape({
    dirty: noteDirty,
    onLeave,
    onSave: () => void saveNote(),
    saveLabel: 'Save note',
  })

  if (!overview) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }

  return (
    <div className="space-y-5">
      {overview.totalCount === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          accent="var(--color-habits)"
          title="No habits yet"
          description="Track only what matters. Keep daily input light."
          action={
            <Link to={`${base}/habits`} className="text-sm font-medium underline underline-offset-4">
              Add your first habit
            </Link>
          }
        />
      ) : (
        <div className="space-y-2">
          <SectionHeader
            title="Habits"
            description={`${overview.doneCount} of ${overview.totalCount} done`}
          />
          <div className="space-y-2">
            {overview.habits.map(({ habit, done }) => (
              <HabitToggleRow
                key={habit.id}
                habit={habit}
                done={done}
                onToggle={async (origin) => {
                  const nowDone = await service.toggleHabit(habit.id, date)
                  if (nowDone) celebrate(origin)
                  refresh()
                }}
              />
            ))}
          </div>
        </div>
      )}

      <Panel className="space-y-4">
        <div>
          <span className="mb-1.5 block text-xs font-medium text-ink-soft">How was the day?</span>
          <DayColorPicker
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
            onChange={(event) => setNote(event.target.value)}
            placeholder="One honest line about the day"
            rows={3}
          />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Button size="sm" variant="primary" disabled={!noteDirty} onClick={saveNote}>
              {noteSaved ? <Check className="size-4" /> : null}
              {noteSaved ? 'Saved' : 'Save note'}
            </Button>
            <UnsavedNotice show={confirming} />
          </div>
        </div>
      </Panel>
    </div>
  )
}
