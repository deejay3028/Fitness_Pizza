import { describe, expect, it } from 'vitest'
import { defaultPreferences, goalSchema, preferencesSchema, routineSchema, workoutSchema, type Cardio, type Strength } from '../../shared/model'
import {
  displayNumber, filterWorkouts, fromDistance, fromRoutine, fromWeight, goalProgress,
  localDate, pace, toDistance, toWeight, weekDates, weeklyStats
} from '../../shared/metrics'

const day = '2026-12-08'
const strength: Strength = {
  kind: 'strength', name: 'Evening Strength', date: day,
  exercises: [{ name: 'Squat', sets: [{ weight: 70, reps: 8 }, { weight: 80, reps: 5, rpe: 9 }] }]
}
const cardio: Cardio = { kind: 'cardio', name: 'Park Run', date: '2026-12-07',
  activity: 'running', distance: 5, duration: 25, intensity: 'moderate' }

describe('measurements and dates', () => {
  it('converts measurements using exact unit factors', () => {
    expect(fromWeight(100, 'lb')).toBeCloseTo(45.359237, 9)
    expect(toWeight(45.359237, 'lb')).toBeCloseTo(100)
    expect(fromDistance(10, 'mi')).toBeCloseTo(16.09344, 9)
    expect(toDistance(16.09344, 'mi')).toBeCloseTo(10)
    expect(fromDistance(5, 'km')).toBe(5)
    expect(toDistance(5, 'km')).toBe(5)
    expect(fromWeight(12, 'kg')).toBe(12)
    expect(toWeight(12, 'kg')).toBe(12)
    expect(displayNumber(1.234)).toBe('1.23')
  })

  it('calculates pace with second carry and swims per 100 meters', () => {
    expect(pace(25, 5, 'km', 'running')).toBe('5:00 / km')
    expect(pace(30, 4.828032, 'mi', 'cycling')).toBe('10:00 / mi')
    expect(pace(19.99, 1, 'mi', 'swimming')).toBe('2:00 / 100 m')
    expect(pace(29.99, 5, 'km', 'walking')).toBe('6:00 / km')
    expect(pace(0, 5, 'km', 'running')).toBeNull()
    expect(pace(25, 0, 'km', 'running')).toBeNull()
    expect(pace(NaN, 5, 'km', 'running')).toBeNull()
    expect(pace(25, Infinity, 'km', 'running')).toBeNull()
  })

  it('builds a Monday–Sunday calendar across month and year boundaries', () => {
    expect(localDate(new Date(2027, 0, 1, 18))).toBe('2027-01-01')
    expect(localDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(weekDates('2027-01-03')).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'
    ])
  })
})

describe('validation', () => {
  it('accepts multiple exercises and rejects empty, negative, fractional and excessive values', () => {
    const data = (set: object) => ({ ...strength, exercises: [
      ...strength.exercises, { name: 'Bench Press', sets: [set] }
    ] })
    expect(workoutSchema.safeParse(data({ weight: 0, reps: 1 })).success).toBe(true)
    for (const set of [{ weight: -1, reps: 8 }, { weight: 3, reps: 0 }, { weight: 3, reps: 2.5 },
      { weight: 3, reps: 8, rpe: 10.5 }, { weight: 3, reps: 8, rpe: 0 }, { weight: Infinity, reps: 8 }]) {
      expect(workoutSchema.safeParse(data(set)).success).toBe(false)
    }
    expect(workoutSchema.safeParse({ ...strength, exercises: [] }).success).toBe(false)
    expect(workoutSchema.safeParse({ ...strength, date: '2026-02-30' }).success).toBe(false)
  })

  it('rejects invalid cardio, routine, goal, and preference values', () => {
    expect(workoutSchema.safeParse(cardio).success).toBe(true)
    for (const override of [{ distance: 0 }, { duration: -3 }, { activity: 'skiing' }, { intensity: 8 }]) {
      expect(workoutSchema.safeParse({ ...cardio, ...override }).success).toBe(false)
    }
    expect(routineSchema.safeParse({ name: ' ', exercises: [] }).success).toBe(false)
    expect(goalSchema.safeParse({ kind: 'weekly', name: 'A', target: 1.5 }).success).toBe(false)
    expect(goalSchema.safeParse({ kind: 'distance', name: 'A', target: 2, activity: 'running', start: day, end: cardio.date }).success).toBe(false)
    expect(goalSchema.safeParse({ kind: 'distance', name: 'A', target: 2, activity: 'cycling', start: day, end: day }).success).toBe(true)
    expect(preferencesSchema.parse(defaultPreferences)).toEqual(defaultPreferences)
    expect(preferencesSchema.safeParse({ ...defaultPreferences, distance: 'yards' }).success).toBe(false)
  })
})

describe('workout calculations', () => {
  it('filters dates inclusively and excludes earlier workouts from weekly stats', () => {
    const prior = { ...cardio, date: '2026-12-06' }
    const history = [strength, cardio, prior]
    expect(filterWorkouts(history)).toEqual(history)
    expect(filterWorkouts(history, 'cardio')).toEqual([cardio, prior])
    expect(filterWorkouts(history, '', day, day)).toEqual([strength])
    expect(filterWorkouts(history, '', '', prior.date)).toEqual([prior])
    expect(filterWorkouts(history, '', day, prior.date)).toEqual([])
    expect(weeklyStats(history, day)).toMatchObject({ total: 2, distance: 5, strength: 1, days: [
      { date: '2026-12-07', cardio: 1, strength: 0 }, { date: day, cardio: 0, strength: 1 },
      ...weekDates(day).slice(2).map(date => ({ date, cardio: 0, strength: 0 }))
    ] })
  })

  it('tracks matching activities, deadlines, and the heaviest applicable set', () => {
    const future = { ...cardio, date: '2026-12-09' }
    const cycling = { ...cardio, activity: 'cycling' as const }
    const walk = { ...cardio, activity: 'walking' as const }
    const history = [strength, cardio, future, cycling, walk]
    expect(goalProgress({ kind: 'weekly', name: 'Weekly', target: 5 }, history, day)).toEqual({ current: 4, percent: 80 })
    expect(goalProgress({ kind: 'distance', name: 'Run', target: 4, activity: 'running', start: cardio.date, end: future.date }, history, day))
      .toEqual({ current: 5, percent: 100 })
    expect(goalProgress({ kind: 'distance', name: 'Later', target: 4, activity: 'running', start: future.date, end: future.date }, history, day))
      .toEqual({ current: 0, percent: 0 })
    expect(goalProgress({ kind: 'lift', name: 'Heavier', target: 100, exercise: 'squat', end: day }, history, day))
      .toEqual({ current: 80, percent: 80 })
    expect(goalProgress({ kind: 'lift', name: 'Expired', target: 100, exercise: 'Squat', end: cardio.date }, history, day))
      .toEqual({ current: 0, percent: 0 })
    expect(goalProgress({ kind: 'lift', name: 'Bench', target: 100, exercise: 'Bench', end: future.date }, history, day))
      .toEqual({ current: 0, percent: 0 })
  })

  it('copies routines into independent workout exercises and sets', () => {
    const routine = { name: 'Upper Body', exercises: [
      { name: 'Bench', sets: 2, reps: 6, weight: 60 }, { name: 'Pull-up', sets: 1, reps: 10 }
    ] }
    const draft = fromRoutine(routine, day)
    draft.exercises[0].sets[0].weight = 64
    expect(draft.exercises[0].sets[1]).toEqual({ weight: 60, reps: 6 })
    expect(draft.exercises[1].sets[0]).toEqual({ weight: 0, reps: 10 })
    expect(routine.exercises[0].weight).toBe(60)
    expect(fromRoutine(routine, day).exercises[0].sets[0].weight).toBe(60)
  })
})
