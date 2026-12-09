import { displayNumber, toDistance, toWeight } from '../../shared/metrics'
import type { Preferences, Workout } from '../../shared/model'

export const titleCase = (name: string) => name.charAt(0).toUpperCase() + name.slice(1)
export const formatDate = (date: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'))

export function workoutSummary(workout: Workout, settings: Preferences) {
  if (workout.kind === 'strength') {
    return workout.exercises.length + ' exercises · ' +
      workout.exercises.reduce((count, exercise) => count + exercise.sets.length, 0) + ' sets'
  }
  return displayNumber(toDistance(workout.distance, settings.distance)) + ' ' + settings.distance +
    ' · ' + displayNumber(workout.duration) + ' min'
}

export function goalMeasurement(kind: string, value: number, settings: Preferences) {
  if (kind === 'distance') return displayNumber(toDistance(value, settings.distance)) + ' ' + settings.distance
  if (kind === 'lift') return displayNumber(toWeight(value, settings.weight)) + ' ' + settings.weight
  return displayNumber(value) + ' workouts'
}
