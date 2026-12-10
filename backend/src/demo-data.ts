// Builds date-relative demo records and inserts them once per database in a transaction.
import type { Pool } from 'pg'
import { transaction } from './db.js'
import { writeGoal, writeRoutine, writeWorkout } from './services.js'
import { fromRoutine, localDate, weekDates } from '../../shared/metrics.js'
import type { Cardio, Goal, Routine } from '../../shared/model.js'

const routines: Routine[] = [
  { name: 'Upper Body Strength', exercises: [
    { name: 'Bench Press', sets: 3, reps: 8, weight: 55 },
    { name: 'Dumbbell Row', sets: 3, reps: 10, weight: 22 },
    { name: 'Overhead Press', sets: 3, reps: 8, weight: 30 }
  ] },
  { name: 'Lower Body Strength', exercises: [
    { name: 'Back Squat', sets: 3, reps: 8, weight: 70 },
    { name: 'Romanian Deadlift', sets: 3, reps: 10, weight: 50 }
  ] }
]

function demoRecords(now: Date) {
  const today = localDate(now)
  const currentTime = [now.getHours(), now.getMinutes()].map(value => String(value).padStart(2, '0')).join(':')
  const week = weekDates(today)
  const weekStart = new Date(week[0] + 'T12:00:00Z')
  const day = (offset: number) => new Date(weekStart.getTime() + offset * 86400000).toISOString().slice(0, 10)
  const weekDay = week.indexOf(today)
  const cardio: Cardio[] = [
    { kind: 'cardio', date: day(Math.max(0, weekDay - 1)), activity: 'running', name: 'Neighborhood Run',
      distance: 5.2, duration: 31, intensity: 'moderate', notes: 'Steady effort on the park loop.' },
    { kind: 'cardio', date: today, activity: 'cycling', name: 'Riverside Ride',
      distance: 17.6, duration: 54, intensity: 'easy' },
    { kind: 'cardio', date: day(-3), activity: 'running', name: 'Saturday Run',
      distance: 7.1, duration: 44, intensity: 'moderate' }
  ]
  const workouts = [
    ...cardio,
    fromRoutine(routines[0], day(Math.max(0, weekDay - 2))),
    fromRoutine(routines[1], today),
    fromRoutine(routines[1], day(-5))
  ].map((workout, index) => {
    const time = ['07:30', '16:15', '09:00', '11:30', '18:00', '12:45'][index]
    return { ...workout, time: workout.date === today && time > currentTime ? currentTime : time }
  })
  const goals: Goal[] = [
    { kind: 'weekly', name: 'Build a consistent routine', target: 5 },
    { kind: 'distance', name: 'Run 12 miles this week', target: 19.312128, activity: 'running', start: week[0], end: week[6] },
    { kind: 'lift', name: 'Increase my bench press', target: 65, exercise: 'Bench Press', end: day(28) }
  ]
  return { workouts, goals }
}

const identity = (index: number) => '10000000-0000-4000-8000-' + String(index).padStart(12, '0')
export async function seedDemo(pool: Pool, now = new Date()) {
  await transaction(pool, async db => {
    // Keep the seed marker and the sample records in one transaction so a failed seed can be retried.
    await db.query('SELECT pg_advisory_xact_lock(420002)')
    await db.query('CREATE TABLE IF NOT EXISTS demo_seed_versions (version int PRIMARY KEY)')
    const marker = await db.query('INSERT INTO demo_seed_versions VALUES(1) ON CONFLICT DO NOTHING RETURNING version')
    if (!marker.rowCount) return
    const { workouts, goals } = demoRecords(now)
    for (const [index, routine] of routines.entries()) {
      const id = identity(index + 1)
      await db.query("INSERT INTO routines(id,user_id,name) VALUES($1,'demo',$2)", [id, routine.name])
      await writeRoutine(db, id, routine)
    }
    for (const [index, workout] of workouts.entries()) {
      const id = identity(index + 11)
      await db.query("INSERT INTO workouts(id,user_id,name,date,kind) VALUES($1,'demo',$2,$3,$4)",
        [id, workout.name, workout.date, workout.kind])
      await writeWorkout(db, id, workout)
    }
    for (const [index, goal] of goals.entries()) {
      const id = identity(index + 21)
      await db.query("INSERT INTO goals(id,user_id,name,kind,target) VALUES($1,'demo',$2,'weekly',1)", [id, goal.name])
      await writeGoal(db, id, goal)
    }
  })
}
