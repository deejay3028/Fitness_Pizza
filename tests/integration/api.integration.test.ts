// Tests HTTP workflows and data persistence against an isolated PostgreSQL schema.
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Pool } from 'pg'
import { createApp } from '../../backend/src/app'
import { migrate, sourceMigrations } from '../../backend/src/db'
import { seedDemo } from '../../backend/src/demo-data'
import { fromRoutine, weekDates } from '../../shared/metrics'
import type { Cardio, Routine, Strength } from '../../shared/model'

const strength: Strength = { kind: 'strength', name: 'Push day', date: '2026-12-08',
  exercises: [{ name: 'Bench Press', sets: [{ weight: 55, reps: 8, rpe: 7 }, { weight: 57.5, reps: 6 }] }] }
const cardio: Cardio = { kind: 'cardio', name: 'Morning Run', date: strength.date,
  activity: 'running', duration: 25, distance: 5, intensity: 'moderate', notes: 'Park loop' }

describe('REST API and PostgreSQL', () => {
  let admin: Pool
  let pool: Pool
  let app: ReturnType<typeof createApp>
  let base: string
  const schema = 'integration_' + randomUUID().replaceAll('-', '')

  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL
    if (!url || !new URL(url).pathname.endsWith('_test')) {
      throw new Error('Set TEST_DATABASE_URL to a separate PostgreSQL database with a name ending in _test')
    }
    admin = new Pool({ connectionString: url })
    await admin.query('CREATE SCHEMA ' + schema)
    pool = new Pool({ connectionString: url, options: '-c search_path=' + schema })
    await migrate(pool, sourceMigrations)
    await migrate(pool, sourceMigrations)
    app = createApp(pool)
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    base = 'http://127.0.0.1:' + (app.address() as AddressInfo).port + '/api/'
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE workouts, routines, goals, exercises CASCADE')
    await pool.query("UPDATE user_preferences SET name='Demo Athlete', weight='lb', distance='mi' WHERE user_id='demo'")
  })

  afterAll(async () => {
    await app?.[Symbol.asyncDispose]()
    await pool?.end()
    if (admin) {
      await admin.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE')
      await admin.end()
    }
  })

  async function api(path: string, method = 'GET', input?: unknown, expected = method === 'POST' ? 201 : 200) {
    const response = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json' },
      body: input === undefined ? undefined : JSON.stringify(input)
    })
    const result = await response.json()
    expect(response.status, JSON.stringify(result)).toBe(expected)
    return result
  }

  it('creates and retrieves a strength workout with numbered sets in PostgreSQL', async () => {
    const created = await api('workouts', 'POST', strength)
    expect(created).toMatchObject(strength)
    expect(await api('workouts/' + created.id)).toEqual(created)
    const result = await pool.query('SELECT position,weight,reps FROM workout_sets ORDER BY position')
    expect(result.rows).toEqual([{ position: 0, weight: 55, reps: 8 }, { position: 1, weight: 57.5, reps: 6 }])
  })

  it('sorts workouts newest first by completion date and time', async () => {
    const morning = await api('workouts', 'POST', { ...cardio, time: '08:00' })
    const legacy = await api('workouts', 'POST', strength)
    const evening = await api('workouts', 'POST', { ...strength, time: '18:30' })
    const yesterday = await api('workouts', 'POST', { ...strength, date: '2026-12-07', time: '23:00' })
    expect(await api('workouts')).toEqual([evening, morning, legacy, yesterday])
    expect(evening.time).toBe('18:30')
    expect(legacy).not.toHaveProperty('time')
    expect(await api('workouts/' + evening.id, 'PUT', strength)).toMatchObject({ time: '18:30' })
    await api('workouts', 'POST', { ...strength, time: '25:00' }, 400)
  })

  it('seeds every workout at or before the current time early on Monday', async () => {
    await seedDemo(pool, new Date(2026, 11, 7, 0, 5))
    const workouts: { date: string; time: string }[] = await api('workouts')
    expect(workouts).toHaveLength(6)
    expect(workouts.every(({ date, time }) => time && date + 'T' + time <= '2026-12-07T00:05')).toBe(true)
    expect(workouts).toContainEqual(expect.objectContaining({ date: '2026-12-07', time: '00:05' }))
  })

  it('persists cardio data and unit preferences', async () => {
    const settings = { name: 'Runner', distance: 'km', weight: 'kg' }
    await api('preferences/demo', 'PUT', settings)
    expect(await api('preferences/demo')).toEqual(settings)
    const created = await api('workouts', 'POST', cardio)
    expect(await api('workouts/' + created.id)).toEqual(created)
    expect(created).toMatchObject(cardio)
  })

  it('loads a saved routine into a draft and persists the modified session independently', async () => {
    const routine: Routine = { name: 'Full Body', exercises: [
      { name: 'Squat', sets: 2, reps: 8, weight: 60 }, { name: 'Push-up', sets: 1, reps: 12 }
    ] }
    const saved = await api('routines', 'POST', routine)
    const persistedRoutine = await api('routines/' + saved.id)
    const draft = fromRoutine(persistedRoutine, strength.date)
    draft.exercises[0].sets[0].weight = 62
    const workout = await api('workouts', 'POST', draft)
    expect(await api('workouts/' + workout.id)).toMatchObject(draft)
    expect(await api('routines/' + saved.id)).toMatchObject(routine)
    const reversed = { ...routine, exercises: [...routine.exercises].reverse() }
    await api('routines/' + saved.id, 'PUT', reversed)
    expect(await api('routines/' + saved.id)).toMatchObject(reversed)
    await api('routines/' + saved.id, 'DELETE')
    expect(await api('routines')).toEqual([])
    expect(await api('workouts')).toHaveLength(1)
  })

  it('saves goal types and replaces type-specific fields when a goal changes', async () => {
    const [start, , , , , , end] = weekDates(strength.date)
    const distance = { kind: 'distance', name: 'Run 10 km', target: 10, activity: 'running', start, end }
    const saved = await api('goals', 'POST', distance)
    const path = 'goals/' + saved.id
    expect(await api(path)).toEqual({ ...distance, id: saved.id })

    const lift = { kind: 'lift', name: 'Bench 100 kg', exercise: 'Bench Press', target: 100, end }
    await api(path, 'PUT', lift)
    expect(await api(path)).toEqual({ ...lift, id: saved.id })

    const weekly = { kind: 'weekly', name: 'Four workouts', target: 4 }
    await api(path, 'PUT', weekly)
    expect(await api('goals')).toEqual([{ ...weekly, id: saved.id }])
    await api(path, 'DELETE')
    expect(await api('goals')).toEqual([])
  })

  it('replaces workout details on update and removes the workout on deletion', async () => {
    const created = await api('workouts', 'POST', strength)
    const path = 'workouts/' + created.id
    await api(path, 'PUT', cardio)
    expect((await pool.query('SELECT count(*)::int AS count FROM workout_sets')).rows[0].count).toBe(0)
    expect(await api(path)).toMatchObject(cardio)
    await api(path, 'DELETE')
    expect(await api(path, 'GET', undefined, 404)).toMatchObject({ name: 'NotFound' })
  })

  it('rejects invalid input without persisting partial sessions or exercises', async () => {
    const bad = { ...strength, exercises: [...strength.exercises, { name: 'Invalid', sets: [{ weight: -2, reps: 0 }] }] }
    expect(await api('workouts', 'POST', bad, 400)).toMatchObject({ name: 'BadRequest' })
    expect(await api('workouts')).toEqual([])
    expect(await api('exercises')).toEqual([])
  })

  it('preserves the original session when PostgreSQL rejects a replacement after its old details are removed', async () => {
    const created = await api('workouts', 'POST', strength)
    // Force a database-side failure after validation accepts the replacement.
    await pool.query('ALTER TABLE cardio_activities ADD CONSTRAINT test_short_distance CHECK (distance < 5)')
    try {
      await api('workouts/' + created.id, 'PUT', cardio, 500)
      expect(await api('workouts/' + created.id)).toEqual(created)
      expect((await pool.query('SELECT count(*)::int AS count FROM workout_sets')).rows[0].count).toBe(2)
      expect((await pool.query('SELECT count(*)::int AS count FROM cardio_activities')).rows[0].count).toBe(0)
    } finally {
      await pool.query('ALTER TABLE cardio_activities DROP CONSTRAINT test_short_distance')
    }
  })

  it('scopes records to the demo owner, even when a different owner is supplied', async () => {
    const otherId = randomUUID()
    await pool.query("INSERT INTO users VALUES ('other') ON CONFLICT DO NOTHING")
    await pool.query("INSERT INTO workouts(id,user_id,name,date,kind) VALUES($1,'other','Private',$2,'strength')", [otherId, strength.date])
    const created = await api('workouts', 'POST', { ...strength, user_id: 'other' })
    expect(await api('workouts?user_id=other')).toEqual([created])
    await api('workouts/' + otherId, 'DELETE', undefined, 404)
    await api('preferences/other', 'GET', undefined, 404)
    expect((await pool.query('SELECT user_id FROM workouts WHERE id=$1', [created.id])).rows[0].user_id).toBe('demo')
  })

  it('supports exercise catalog CRUD and protects referenced exercises', async () => {
    const created = await api('exercises', 'POST', { name: 'Press' })
    await api('exercises', 'POST', { name: 'PRESS' }, 409)
    await api('exercises/' + created.id, 'PUT', { name: 'Bench Press' })
    await api('workouts', 'POST', strength)
    await api('exercises/' + created.id, 'DELETE', undefined, 409)
    expect(await api('exercises/' + created.id)).toMatchObject({ name: 'Bench Press' })
  })
})
