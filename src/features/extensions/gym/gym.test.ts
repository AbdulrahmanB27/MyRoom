import { describe, expect, it } from 'vitest'
import { createMemoryStorage } from '@/adapters/memory/memoryStorage'
import { addDays, todayKey } from '@/core/utils/dates'
import { cleanInput, COLLECTION, gymService, progress, setLabel, training, weeklyGoal, workoutRows, type Exercise, type GymInput } from './gym'

function squat(weight = 50, reps = 8): Exercise {
  return { name: 'Squat', unit: 'kg', sets: [{ weight, reps }] }
}

function workout(day: string, exercise = squat()): GymInput {
  return { kind: 'workout', title: 'Legs', day, time: '', exercises: [exercise] }
}

const plan: GymInput = { ...workout(''), kind: 'plan' }

describe('Gym entries', () => {
  it('accepts only whole training-day targets from one to seven, with off as the fallback', () => {
    expect([undefined, '4', 2.5, -1, 0, 1, 4, 7, 8].map(weeklyGoal)).toEqual([0, 0, 0, 0, 0, 1, 4, 7, 0])
  })
  it('keeps a reusable plan, scheduled copy and logged sets independent', async () => {
    const storage = createMemoryStorage()
    const gym = gymService(storage)
    const today = todayKey()
    const template = await gym.save(plan)
    const session = await gym.save({ ...plan, kind: 'session', day: addDays(today, 1), time: '07:30' }, template)
    const logged = await gym.save(workout(today), template)
    await gym.save({ ...plan, exercises: [squat(75)] }, template)
    const completed = await gym.save(workout(today, squat(55, 6)), session)
    expect(completed.id).toBe(session.id)
    expect(completed.id).not.toBe(logged.id)
    const { rows } = await gym.list()
    expect(rows).toHaveLength(3)
    expect(rows.find(row => row.id === template.id)?.exercises[0].sets[0].weight).toBe(75)
    expect(rows.filter(row => row.kind === 'session')).toHaveLength(0)
    expect(progress(rows, today).trained.size).toBe(1)
    expect(progress(rows, today).bests[0].heaviest?.weight).toBe(55)
    await gym.remove(completed)
    const restored = createMemoryStorage()
    await restored.importData(await storage.exportData([COLLECTION]))
    const after = await gymService(restored).list()
    expect(after.rows).toHaveLength(2)
    expect(progress(after.rows, today).bests[0].heaviest?.weight).toBe(50)
  })

  it('avoids duplicate completions, stale edits and deletes', async () => {
    const storage = createMemoryStorage()
    const gym = gymService(storage)
    const today = todayKey()
    const session = await gym.save({ ...workout(today), kind: 'session' })
    const both = await Promise.allSettled([
      gym.save(workout(today, squat(60)), session),
      gymService(storage).save(workout(today, squat(70)), session),
    ])
    expect(both.map(r => r.status)).toEqual(['fulfilled', 'rejected'])
    await expect(gym.remove(session)).rejects.toThrow('changed')
    await expect(gym.save(session, session)).rejects.toThrow('changed')
    const { rows } = await gym.list()
    expect(rows).toHaveLength(1)
    expect(rows[0].exercises[0].sets[0].weight).toBe(60)
  })

  it('rejects impossible dates, blank exercises, invalid units and invalid sets', async () => {
    const gym = gymService(createMemoryStorage())
    await expect(gym.save(workout(addDays(todayKey(), 1)))).rejects.toThrow('future date')
    await expect(gym.save({ ...workout(addDays(todayKey(), -1)), kind: 'session' })).rejects.toThrow('future date')
    for (const patch of [
      { day: '2025-02-29' }, { time: '23:60' }, { exercises: [] }, { title: 'a'.repeat(101) },
      { exercises: [{ ...squat(), name: '   ' }] }, { exercises: [{ ...squat(), sets: [] }] },
      { exercises: [{ ...squat(), unit: 'ton' }] }, { exercises: [{ ...squat(), unit: 'bodyweight' }] },
      { exercises: [squat(NaN)] }, { exercises: [squat(-5)] }, { exercises: [squat(0)] },
      { exercises: [squat(45, 0)] }, { exercises: [squat(45, 2.5)] }, { exercises: [squat(45, Infinity)] },
    ]) {
      expect(() => cleanInput({ ...workout('2024-02-29'), ...patch } as GymInput)).toThrow()
    }
    expect(cleanInput({ ...plan, title: '  ' }).title).toBe('Squat')
    expect((await gym.list()).rows).toEqual([])
  })

  it('keeps malformed imports out of the view and preserves them for recovery', async () => {
    const storage = createMemoryStorage()
    const gym = gymService(storage)
    await gym.save(plan)
    const backup = await storage.exportData()
    const first = backup.collections[COLLECTION][0]
    const broken = { ...first, id: 'invalid', exercises: [null] }
    backup.collections[COLLECTION].push(broken)
    await storage.importData(backup)
    const data = await gym.list()
    expect(data.rows).toHaveLength(1)
    expect(data.skipped).toBe(1)
    expect((await storage.exportData()).collections[COLLECTION]).toHaveLength(2)
  })
})

describe('Training progress', () => {
  it('counts each training day once and keeps the current streak through today', () => {
    const history: GymInput[] = [
      workout('2024-02-28'), workout('2024-02-29'), workout('2024-03-01'),
      workout('2024-03-03'), workout('2024-03-03'), workout('2024-03-04'),
      { ...workout('2024-03-02', squat(100)), kind: 'session' }, plan,
    ]
    const stats = progress(history, '2024-03-05')
    expect(stats.trained.size).toBe(5)
    expect(stats.streak).toBe(2)
    expect(stats.longest).toBe(3)
    expect(progress(history, '2024-03-06').streak).toBe(0)
    expect(progress([plan], '2024-03-06').longest).toBe(0)
  })

  it('compares every set across kg and lb, normalizes names and separates rep records', () => {
    const barbell: Exercise = { ...squat(), sets: [{ weight: 60, reps: 3 }, { weight: 65.5, reps: 1 }] }
    const pounds: Exercise = { ...squat(120, 7), name: '  sQUAT ', unit: 'lb' }
    const pushUps: Exercise = { name: 'Push-up', unit: 'bodyweight', sets: [{ weight: 0, reps: 19 }] }
    const { bests } = progress([
      workout('2025-02-01', barbell), workout('2025-02-02', pounds),
      workout('2025-02-02', pushUps), workout('2025-02-04', squat(100)),
    ], '2025-02-03')
    expect(bests).toHaveLength(2)
    const squats = bests.find(best => best.name === 'Squat')!
    expect(squats.heaviest).toMatchObject({ weight: 65.5, unit: 'kg', reps: 1 })
    expect(squats.mostReps).toMatchObject({ weight: 120, unit: 'lb', reps: 7 })
    const push = bests.find(best => best.name === 'Push-up')!
    expect(push.heaviest).toBeUndefined()
    expect(setLabel(push.mostReps, push.mostReps.unit)).toBe('19 reps at bodyweight')
  })
})

describe('Training stats', () => {
  it('converts to the usual unit and estimates only from short sets', () => {
    const pounds: Exercise = { name: 'squat ', unit: 'lb', sets: [{ weight: 100, reps: 1 }] }
    const data = training([
      workout('2026-02-02', { name: 'Squat', unit: 'kg', sets: [{ weight: 60, reps: 10 }, { weight: 50, reps: 20 }] }),
      workout('2026-02-04', pounds), workout('2026-02-04', { name: 'Pull-up', unit: 'bodyweight', sets: [{ weight: 0, reps: 9 }] }),
      workout('2026-02-09'), plan,
    ], '2026-02-05')
    expect(data.unit).toBe('kg')
    expect(data.days['2026-02-02']).toEqual({ workouts: 1, sets: 2, volume: 1600 })
    expect(data.days['2026-02-04']).toMatchObject({ workouts: 2, sets: 2 })
    expect(data.days['2026-02-09']).toBeUndefined()
    const [squats, pulls] = data.exercises
    expect(squats.days.map((day) => Math.round(day.oneRep))).toEqual([80, 45])
    expect(pulls.days[0]).toMatchObject({ volume: 0, reps: 9, oneRep: 0 })
  })

  it('exports one row per logged set and no plans', () => {
    expect(workoutRows([plan, workout('2026-02-02')])).toEqual([
      ['Date', 'Time', 'Workout', 'Exercise', 'Set', 'Reps', 'Weight', 'Unit'],
      ['2026-02-02', '', 'Legs', 'Squat', 1, 8, 50, 'kg'],
    ])
  })
})
