import type { Goal, Workout, Routine, Strength } from './model.js'

export function localDate(now = new Date()) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return [year, month, day].join('-')
}

export function weekDates(today: string) {
  const start = new Date(today + 'T12:00:00Z')
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7)
  return Array.from({ length: 7 }, (_, index) =>
    new Date(start.getTime() + index * 86400000).toISOString().slice(0, 10))
}

export const toWeight = (value: number, unit: 'lb' | 'kg') => unit === 'lb' ? value / 0.45359237 : value
export const fromWeight = (value: number, unit: 'lb' | 'kg') => unit === 'lb' ? value * 0.45359237 : value
export const toDistance = (value: number, unit: 'mi' | 'km') => unit === 'mi' ? value / 1.609344 : value
export const fromDistance = (value: number, unit: 'mi' | 'km') => unit === 'mi' ? value * 1.609344 : value
export const displayNumber = (value: number) => Number(value.toFixed(2)).toLocaleString()

export function pace(minutes: number, km: number, unit: 'mi' | 'km', activity: string) {
  if (!Number.isFinite(minutes) || !Number.isFinite(km) || minutes <= 0 || km <= 0) return null
  const distance = activity === 'swimming' ? km * 10 : toDistance(km, unit)
  const seconds = Math.round(minutes * 60 / distance)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') +
    (activity === 'swimming' ? ' / 100 m' : ' / ' + unit)
}

export function filterWorkouts<T extends Workout>(workouts: T[], kind = '', start = '', end = '') {
  return workouts.filter(workout => (!kind || workout.kind === kind) &&
    (!start || workout.date >= start) && (!end || workout.date <= end))
}

export function weeklyStats(workouts: Workout[], today: string) {
  const dates = weekDates(today)
  const week = filterWorkouts(workouts, '', dates[0], today)
  return {
    total: week.length,
    strength: filterWorkouts(week, 'strength').length,
    distance: week.reduce((sum, workout) => sum + (workout.kind === 'cardio' ? workout.distance : 0), 0),
    days: dates.map(date => ({
      date, strength: filterWorkouts(week, 'strength', date, date).length,
      cardio: filterWorkouts(week, 'cardio', date, date).length
    }))
  }
}

export function goalProgress(goal: Goal, workouts: Workout[], today: string) {
  let current = 0
  if (goal.kind === 'weekly') {
    current = weeklyStats(workouts, today).total
  } else if (goal.kind === 'distance') {
    current = filterWorkouts(workouts, 'cardio', goal.start, goal.end < today ? goal.end : today)
      .reduce((sum, workout) => sum + (workout.kind === 'cardio' && workout.activity === goal.activity ? workout.distance : 0), 0)
  } else {
    for (const workout of filterWorkouts(workouts, 'strength', '', goal.end < today ? goal.end : today)) {
      if (workout.kind !== 'strength') continue
      for (const exercise of workout.exercises) {
        if (exercise.name.toLowerCase() !== goal.exercise.toLowerCase()) continue
        for (const set of exercise.sets) current = Math.max(current, set.weight)
      }
    }
  }
  return { current, percent: current >= goal.target ? 100 : Math.min(99, Math.round(100 * current / goal.target)) }
}

export function fromRoutine(routine: Routine, date: string): Strength {
  return {
    kind: 'strength', date, name: routine.name,
    exercises: routine.exercises.map(exercise => ({
      name: exercise.name,
      sets: Array.from({ length: exercise.sets }, () => ({ weight: exercise.weight ?? 0, reps: exercise.reps }))
    }))
  }
}
