import { inTurn } from '@/core/storage/writeQueue'
import type { BaseEntity, StorageInterface } from '@/core/types'
import { daysBetween, isDateKey, todayKey } from '@/core/utils/dates'
import { isTimeValue } from '@/design/dateInput'

export const COLLECTION = 'ext-gym-tracker.entries'
export const MAX_EXERCISES = 60
export const MAX_SETS = 100
export type Kind = 'workout' | 'session' | 'plan'
export type Unit = 'kg' | 'lb' | 'bodyweight'

export interface GymSet {
  reps: number
  weight: number
}

export interface Exercise {
  name: string
  unit: Unit
  sets: GymSet[]
}

export interface GymInput {
  kind: Kind
  title: string
  day: string
  time: string
  exercises: Exercise[]
}

export interface GymEntry extends BaseEntity, GymInput {}

function cleanName(value: string) {
  return value.trim().replace(/\s+/g, ' ')
}

function cleanExercise(exercise: Exercise, index: number): Exercise {
  if (typeof exercise?.name !== 'string' || !exercise.name.trim() || exercise.name.length > 80) {
    throw new Error(`Enter a name of up to 80 characters for exercise ${index + 1}.`)
  }
  const name = cleanName(exercise.name)
  const unit = exercise.unit
  if (unit !== 'kg' && unit !== 'lb' && unit !== 'bodyweight') throw new Error(`Choose a unit for ${name}.`)
  if (!Array.isArray(exercise.sets) || !exercise.sets.length || exercise.sets.length > MAX_SETS) {
    throw new Error(`Enter 1 to ${MAX_SETS} sets for ${name}.`)
  }
  const sets = exercise.sets.map((set, i) => {
    if (!Number.isInteger(set?.reps) || set.reps < 1 || set.reps > 9999) {
      throw new Error(`Enter 1 to 9,999 whole reps for ${name}, set ${i + 1}.`)
    }
    if (unit === 'bodyweight' ? set.weight !== 0 : !Number.isFinite(set.weight) || set.weight <= 0 || set.weight > 99999) {
      throw new Error(`Enter a positive weight for ${name}, set ${i + 1}, or choose Bodyweight.`)
    }
    return { reps: set.reps, weight: set.weight }
  })
  return { name, unit, sets }
}

export function cleanInput(input: GymInput): GymInput {
  const { kind, title, day, time } = input
  if (kind !== 'workout' && kind !== 'session' && kind !== 'plan') throw new Error('Choose a workout, session or plan.')
  if (typeof title !== 'string' || title.length > 100) throw new Error('Keep the workout name within 100 characters.')
  if (kind === 'plan' ? day !== '' || time !== '' : !isDateKey(day)) throw new Error('Choose a valid training day.')
  if (time !== '' && !isTimeValue(time)) throw new Error('Choose a valid time or clear it.')
  if (!Array.isArray(input.exercises) || !input.exercises.length || input.exercises.length > MAX_EXERCISES) {
    throw new Error(`Add 1 to ${MAX_EXERCISES} exercises.`)
  }
  const exercises = input.exercises.map(cleanExercise)
  return { kind, title: cleanName(title) || exercises[0].name, day, time, exercises }
}

export function gymService(storage: StorageInterface) {
  const entries = storage.store<GymEntry>(COLLECTION)
  async function verify(previous: GymEntry) {
    const latest = await entries.getById(previous.id)
    // A newly completed session must never be turned back into a queued one by a stale editor.
    if (!latest || latest.archived || latest.updatedAt !== previous.updatedAt ||
        JSON.stringify(cleanInput(latest)) !== JSON.stringify(cleanInput(previous))) {
      throw new Error('This entry changed in another window. Close and reopen it to see the latest version.')
    }
  }
  return {
    async list() {
      const rows: GymEntry[] = []
      let skipped = 0
      for (const row of await entries.list({ sortBy: 'updatedAt', sortDir: 'desc' })) {
        try {
          rows.push({ ...row, ...cleanInput(row) })
        } catch {
          // Keep good history available after restoring a partially damaged backup.
          skipped++
        }
      }
      return { rows, skipped }
    },
    save(input: GymInput, previous?: GymEntry) {
      return inTurn(storage, COLLECTION, async () => {
        const clean = cleanInput(input)
        const today = todayKey()
        if (clean.kind === 'workout' && clean.day > today) throw new Error('Schedule a session to train on a future date.')
        if (clean.kind === 'session' && clean.day < today && clean.day !== previous?.day) {
          throw new Error('Choose today or a future date to schedule a workout.')
        }
        // A session is a snapshot of its plan. Completing it updates the same row
        // once. A plan is never consumed, even when used for an immediate workout.
        if (previous && (clean.kind === previous.kind || (previous.kind === 'session' && clean.kind === 'workout'))) {
          await verify(previous)
          return entries.update(previous.id, clean)
        }
        return entries.create(clean)
      })
    },
    remove(previous: GymEntry) {
      return inTurn(storage, COLLECTION, async () => {
        await verify(previous)
        await entries.delete(previous.id)
      })
    },
  }
}

interface Result extends GymSet {
  unit: Unit
  day: string
}

interface PersonalBest {
  name: string
  heaviest?: Result
  mostReps: Result
}

const kilograms = (set: Result) => set.unit === 'lb' ? set.weight * 0.45359237 : set.weight

/** Compare mixed units in kg while retaining the actual load and unit used on the day. */
export function progress(entries: GymInput[], today: string) {
  const trained = new Set<string>()
  const records = new Map<string, PersonalBest>()
  for (const { kind, day, exercises } of entries) {
    if (kind !== 'workout' || day > today) continue
    trained.add(day)
    for (const exercise of exercises) {
      const key = cleanName(exercise.name).toLowerCase()
      for (const set of exercise.sets) {
        const result = { ...set, day, unit: exercise.unit }
        const best: PersonalBest = records.get(key) ?? { name: exercise.name, mostReps: result }
        const heavy = best.heaviest
        const reps = best.mostReps
        if (result.weight && (!heavy || kilograms(result) > kilograms(heavy) ||
          (kilograms(result) === kilograms(heavy) && result.reps > heavy.reps))) {
          best.heaviest = result
        }
        if (result.reps > reps.reps || (result.reps === reps.reps && kilograms(result) > kilograms(reps))) {
          best.mostReps = result
        }
        records.set(key, best)
      }
    }
  }
  const days = [...trained].sort()
  let streak = 0
  let longest = 0
  for (let i = 0; i < days.length; i++) {
    streak = i && daysBetween(days[i - 1], days[i]) === 1 ? streak + 1 : 1
    longest = Math.max(streak, longest)
  }
  // Today's workout is still possible when the last completed day was yesterday.
  if (days.length && daysBetween(days[days.length - 1], today) > 1) streak = 0
  return { trained, streak, longest, bests: [...records.values()].sort((a, b) => a.name.localeCompare(b.name)) }
}

export function scheduleOrder(a: GymInput, b: GymInput) {
  return a.day.localeCompare(b.day) || a.time.localeCompare(b.time)
}

export function setLabel(set: GymSet, unit: Unit) {
  const reps = `${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}`
  return unit === 'bodyweight' ? `${reps} at bodyweight` : `${set.weight} ${unit} × ${reps}`
}
