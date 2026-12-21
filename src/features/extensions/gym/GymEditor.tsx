import { Check, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useStorage } from '@/core/runtime/RuntimeProvider'
import { announceDataChange, announceLocalDataChange } from '@/core/storage/changeFeed'
import { todayKey } from '@/core/utils/dates'
import { Button, DateField, IconButton, Input, Panel, Select, TimeField, UnsavedNotice } from '@/design/components'
import { confirmAction } from '@/design/dialogs'
import { useUnsavedEscape } from '@/design/keyboard'
import { showToast } from '@/design/toasts'
import {
  COLLECTION, gymService, MAX_EXERCISES, MAX_SETS, type Exercise, type GymEntry, type GymInput, type Kind, type Unit,
} from './gym'

export interface EditorTarget {
  kind: Kind
  entry?: GymEntry
  day?: string
}

function blankExercise(unit: Unit = 'kg'): Exercise {
  return { name: '', unit, sets: [{ reps: 8, weight: unit === 'bodyweight' ? 0 : NaN }] }
}

function initial({ kind, entry, day }: EditorTarget): GymInput {
  const editing = entry?.kind === kind
  const date = editing ? entry.day : day ?? todayKey()
  return {
    kind,
    day: kind === 'plan' ? '' : date,
    time: kind !== 'plan' && entry?.day === date ? entry.time : '',
    title: entry?.title ?? '',
    exercises: entry?.exercises ?? [blankExercise()],
  }
}

interface ExerciseFieldsProps {
  exercise: Exercise
  index: number
  change: (exercise: Exercise) => void
  remove?: () => void
}

function ExerciseFields({ exercise, index, change, remove }: ExerciseFieldsProps) {
  const { sets, name, unit } = exercise
  const label = `Exercise ${index + 1}`
  const weighted = unit !== 'bodyweight'
  function updateSet(row: number, field: 'reps' | 'weight', value: number) {
    change({ ...exercise, sets: sets.map((set, i) => i === row ? { ...set, [field]: value } : set) })
  }
  function units(next: Unit) {
    const updated = sets.map(set => ({ ...set, weight: next === 'bodyweight' ? 0 : weighted ? set.weight : NaN }))
    change({ ...exercise, unit: next, sets: updated })
  }

  return (
    <fieldset className="min-w-0 space-y-3 border-t border-line pt-3">
      <legend className="sr-only">{label}</legend>
      <div className="flex items-center justify-between gap-1">
        <span className="text-sm font-semibold">{label}</span>
        {remove && <IconButton size="sm" tone="danger" label={`Remove exercise ${index + 1}`} onClick={remove}><X className="size-4" /></IconButton>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Input aria-label={`${label} name`} className="min-w-0 flex-[2_1_11rem]" placeholder="Exercise name" required
          maxLength={80} value={name} onChange={e => change({ ...exercise, name: e.target.value })} />
        <Select className="min-w-0 flex-[1_0_9rem]" aria-label={`${label} weight unit`} value={unit}
          onChange={e => units(e.target.value as Unit)}>
          <option value="kg">Kilograms (kg)</option>
          <option value="lb">Pounds (lb)</option>
          <option value="bodyweight">Bodyweight</option>
        </Select>
      </div>
      <div className={`grid items-center gap-x-2 gap-y-1.5 text-xs text-ink-soft tabular-nums ${weighted
        ? 'grid-cols-[2rem_minmax(0,1fr)_minmax(0,1.25fr)_auto]'
        : 'grid-cols-[2rem_minmax(0,1fr)_auto]'}`}>
        <span>Set</span><span>Reps</span>{weighted && <span>Weight ({unit})</span>}<span />
        {sets.map((set, i) => (
          <div key={i} className="contents">
            <span className="font-medium text-ink">{i + 1}</span>
            <Input aria-label={`${label}, set ${i + 1} reps`} type="number" inputMode="numeric"
              min={1} max={9999} step={1} required value={Number.isNaN(set.reps) ? '' : set.reps}
              onChange={e => updateSet(i, 'reps', e.target.valueAsNumber)} />
            {weighted && (
              <Input aria-label={`${label}, set ${i + 1} weight in ${unit}`} type="number" inputMode="decimal"
                min={0} max={99999} step="any" required placeholder={unit} value={Number.isNaN(set.weight) ? '' : set.weight}
                onChange={e => updateSet(i, 'weight', e.target.valueAsNumber)} />
            )}
            <IconButton label={`Remove set ${i + 1} from exercise ${index + 1}`} size="sm" disabled={sets.length === 1}
              onClick={() => change({ ...exercise, sets: sets.filter((_, j) => j !== i) })}>
              <X className="size-4" />
            </IconButton>
          </div>
        ))}
      </div>
      <Button size="sm" disabled={sets.length >= MAX_SETS} onClick={() => change({ ...exercise, sets: [...sets, { ...sets[sets.length - 1] }] })}>
        <Plus className="size-4" /> Add set
      </Button>
    </fieldset>
  )
}

const actions = { plan: 'Save plan', session: 'Schedule session', workout: 'Log workout' }
const names = { plan: 'training plan', session: 'scheduled session', workout: 'workout' }
const confirmations = { plan: 'Training plan saved', session: 'Session scheduled', workout: 'Workout logged' }

export function GymEditor({ target, close }: { target: EditorTarget; close: (kind?: Kind) => void }) {
  const storage = useStorage()
  const { entry, kind } = target
  const editing = entry?.kind === kind
  const completing = entry?.kind === 'session' && kind === 'workout'
  const [start] = useState(() => initial(target))
  const [draft, setDraft] = useState(start)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { exercises } = draft
  const dirty = JSON.stringify(draft) !== JSON.stringify(start)
  const action = editing ? 'Save changes' : completing ? 'Complete workout' : actions[kind]
  const today = todayKey()

  async function save(remove = false) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const service = gymService(storage)
      if (remove && editing) {
        if (!await confirmAction({
          title: `Delete “${entry.title}”?`, message: `This permanently removes this ${names[kind]}.`,
          confirmLabel: 'Delete', tone: 'danger',
        })) return
        await service.remove(entry)
      } else {
        await service.save(draft, entry)
      }
      announceDataChange(COLLECTION)
      announceLocalDataChange()
      showToast({ message: remove ? 'Entry deleted' : editing ? 'Changes saved' : confirmations[kind] })
      close(kind)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Couldn’t save this entry. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const confirming = useUnsavedEscape({ dirty, onLeave: () => { if (!busy) close() }, onSave: () => void save() })
  return (
    <Panel>
      <form className="min-w-0 space-y-4" onSubmit={e => { e.preventDefault(); void save() }}>
        <h3 className="text-lg font-semibold">{editing ? `Edit ${names[kind]}` : completing ? 'Complete workout' :
          kind === 'plan' ? 'New training plan' : actions[kind]}</h3>
        {completing && <p className="text-sm text-ink-soft">Adjust the sets and date to match what you did.</p>}
        <label className="block space-y-1 text-sm">
          <span>{kind === 'plan' ? 'Plan name' : 'Workout name'}</span>
          <Input autoFocus placeholder="Defaults to the first exercise" maxLength={100} value={draft.title}
            onChange={e => setDraft({ ...draft, title: e.target.value })} />
        </label>
        {kind !== 'plan' && (
          <div className="flex flex-wrap gap-3 text-sm">
            <div className="min-w-0 flex-[2_1_11rem] space-y-1">
              <div>Training day</div>
              <DateField aria-label="Training day" value={draft.day} max={kind === 'workout' ? today : undefined}
                min={kind === 'session' && (!editing || entry.day >= today) ? today : undefined}
                onChange={day => setDraft(old => ({ ...old, day }))} />
            </div>
            <div className="min-w-0 flex-[1_1_9rem] space-y-1">
              <div>Time (optional)</div>
              <TimeField aria-label="Training time" clearable placeholder="Any time" value={draft.time}
                onChange={time => setDraft(old => ({ ...old, time }))} />
            </div>
          </div>
        )}
        {exercises.map((exercise, i) => (
          <ExerciseFields key={i} exercise={exercise} index={i}
            change={next => setDraft({ ...draft, exercises: exercises.map((item, j) => i === j ? next : item) })}
            remove={exercises.length === 1 ? undefined : () => setDraft({ ...draft, exercises: exercises.filter((_, j) => i !== j) })} />
        ))}
        <Button disabled={exercises.length >= MAX_EXERCISES} onClick={() => setDraft({
          ...draft, exercises: [...exercises, blankExercise(exercises[exercises.length - 1].unit)],
        })}><Plus className="size-4" /> Add exercise</Button>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <UnsavedNotice show={confirming} />
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button type="submit" variant="primary" disabled={busy}><Check className="size-4" />{action}</Button>
          <Button variant="ghost" disabled={busy} onClick={() => close()}>Cancel</Button>
          {editing && <Button variant="ghost" disabled={busy} className="ml-auto" onClick={() => void save(true)}>
            <Trash2 className="size-4" />Delete
          </Button>}
        </div>
      </form>
    </Panel>
  )
}
