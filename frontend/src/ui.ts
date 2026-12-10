// Formats dates, times, measurements, and workout and goal summaries for display.
import { displayNumber, toDistance, toWeight } from '../../shared/metrics'
import type { Goal, Preferences, Workout } from '../../shared/model'

export const titleCase = (name: string) => name.charAt(0).toUpperCase() + name.slice(1)
export const formatDate = (date: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'))

export function formatWorkoutTime(time: string) {
  // The stored time is a wall-clock reading. Use UTC formatting to preserve it.
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
    .format(new Date('2000-01-01T' + time + ':00Z'))
}

export function weightValue(value: number, unit: Preferences['weight']) {
  return unit === 'lb' ? Math.round(toWeight(value, unit)) : value
}

export function formatWeight(value: number, unit: Preferences['weight']) {
  return displayNumber(weightValue(value, unit))
}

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
  if (kind === 'lift') return formatWeight(value, settings.weight) + ' ' + settings.weight
  return displayNumber(value) + ' workouts'
}

export function goalCompletionSummary(goal: Goal, settings: Preferences) {
  const target = goalMeasurement(goal.kind, goal.target, settings)
  if (goal.kind === 'distance') return `${titleCase(goal.activity)} distance target of ${target} reached.`
  if (goal.kind === 'lift') return `${goal.exercise} target of ${target} reached.`
  return `${goal.target === 1 ? '1 workout' : target} completed this week.`
}
