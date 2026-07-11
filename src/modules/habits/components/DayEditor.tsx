import { CalendarCheck, Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAsyncValue } from '@/core/hooks/useAsyncValue'
import { useModuleBasePath } from '@/core/hooks/useModuleBasePath'
import { Button, EmptyState, Panel, SectionHeader, Textarea } from '@/design/components'
import { useHabitsService } from '../hooks/useHabitsService'
import { DayColorPicker } from './DayColorPicker'
import { HabitToggleRow } from './HabitToggleRow'
import { SleepInput } from './SleepInput'

/**
 * Everything about one day in one place: habit check-offs, day color,
 * sleep, note. Today and past days share this — editing history is a
 * first-class flow.
 */
export function DayEditor({ date }: { date: string }) {
  const service = useHabitsService()
  const base = useModuleBasePath('habits')
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)
  const overview = useAsyncValue(() => service.getDayOverview(date), [service, date, version])

  const [note, setNote] = useState('')
  const [noteSaved, setNoteSaved] = useState(false)
  useEffect(() => {
    setNote(overview?.dayLog?.note ?? '')
  }, [overview?.dayLog?.note])

  if (!overview) {
    return <p className="py-10 text-center text-sm text-ink-soft/70">Loading…</p>
  }

  const noteDirty = note !== (overview.dayLog?.note ?? '')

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
                onToggle={async () => {
                  await service.toggleHabit(habit.id, date)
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
          <span className="mb-1.5 block text-xs font-medium text-ink-soft">Sleep</span>
          <SleepInput
            dayLog={overview.dayLog}
            onSave={async (sleep) => {
              await service.setSleep(date, sleep)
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
          <Button
            size="sm"
            variant="primary"
            className="mt-2"
            disabled={!noteDirty}
            onClick={async () => {
              await service.setNote(date, note)
              refresh()
              setNoteSaved(true)
              setTimeout(() => setNoteSaved(false), 1500)
            }}
          >
            {noteSaved ? <Check className="size-4" /> : null}
            {noteSaved ? 'Saved' : 'Save note'}
          </Button>
        </div>
      </Panel>
    </div>
  )
}
