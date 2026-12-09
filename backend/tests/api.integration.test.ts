import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Pool } from 'pg'
import { createApp } from '../src/app'
import { migrate, sourceMigrations } from '../src/db'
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
    const server = await app.listen(0, '127.0.0.1')
    if (!server.listening) await once(server, 'listening')
    base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/'
  })

  beforeEach(async () => {
    await pool.query('TRUNCATE workouts, routines, goals, exercises CASCADE')
    await pool.query("UPDATE user_preferences SET name='Demo Athlete', weight='lb', distance='mi' WHERE user_id='demo'")
  })

  afterAll(async () => {
    await app?.teardown()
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

  it('persists cardio data and returns average pace in the saved distance unit', async () => {
    const settings = { name: 'Runner', distance: 'km', weight: 'kg' }
    await api('preferences/demo', 'PUT', settings)
    expect(await api('preferences/demo')).toEqual(settings)
    const created = await api('workouts', 'POST', cardio)
    expect(await api('workouts/' + created.id)).toEqual(created)
    expect(created).toMatchObject(cardio)
    expect(await api('cardio-metrics/' + created.id)).toEqual({ pace: '5:00 / km' })
    const result = await pool.query('SELECT distance,duration FROM cardio_activities WHERE workout_id=$1', [created.id])
    expect(result.rows).toEqual([{ distance: 5, duration: 25 }])
  })

  it('loads a saved routine into a draft and persists the modified session independently', async () => {
    const routine: Routine = { name: 'Full Body', exercises: [
      { name: 'Squat', sets: 2, reps: 8, weight: 60 }, { name: 'Push-up', sets: 1, reps: 12 }
    ] }
    const saved = await api('routines', 'POST', routine)
    const draft = await api('routine-drafts/' + saved.id + '?date=' + strength.date)
    expect(draft).toEqual(fromRoutine(routine, strength.date))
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

  it('recalculates weekly, distance, and lifting goal progress from logged workouts', async () => {
    const [start, , , , , , end] = weekDates(strength.date)
    const weekly = await api('goals', 'POST', { kind: 'weekly', name: 'Two workouts', target: 2 })
    const distance = await api('goals', 'POST', { kind: 'distance', name: 'Run 10 km', target: 10, activity: 'running', start, end })
    const lift = await api('goals', 'POST', { kind: 'lift', name: 'Bench 100 kg', exercise: 'Bench Press', target: 100, end })
    const query = 'goal-progress?date=' + strength.date
    expect(await api(query)).toEqual(expect.arrayContaining([expect.objectContaining({ id: weekly.id, current: 0, percent: 0 })]))
    await api('workouts', 'POST', cardio)
    await api('workouts', 'POST', strength)
    expect(await api(query)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: weekly.id, current: 2, percent: 100 }),
      expect.objectContaining({ id: distance.id, current: 5, percent: 50 }),
      expect.objectContaining({ id: lift.id, current: 57.5, percent: 58 })
    ]))
    await api('goals/' + distance.id, 'PUT', { kind: 'weekly', name: 'Four workouts', target: 4 })
    await api('goals/' + lift.id, 'DELETE')
    expect(await api(query)).toEqual(expect.arrayContaining([expect.objectContaining({ id: distance.id, percent: 50 })]))
    expect(await api('goals')).toHaveLength(2)
  })

  it('replaces workout details on update and recalculates goal progress on deletion', async () => {
    const start = weekDates(strength.date)[0]
    const goal = await api('goals', 'POST', { kind: 'distance', name: 'Run 10 km', target: 10, activity: 'running', start, end: strength.date })
    const created = await api('workouts', 'POST', strength)
    await api('workouts/' + created.id, 'PUT', cardio)
    expect((await pool.query('SELECT count(*)::int AS count FROM workout_sets')).rows[0].count).toBe(0)
    expect(await api('workouts/' + created.id)).toMatchObject(cardio)
    const progress = 'goal-progress?date=' + strength.date
    expect(await api(progress)).toEqual([expect.objectContaining({ id: goal.id, current: 5, percent: 50 })])
    await api('workouts/' + created.id, 'DELETE')
    expect(await api('workouts/' + created.id, 'GET', undefined, 404)).toMatchObject({ name: 'NotFound' })
    expect(await api(progress)).toEqual([expect.objectContaining({ current: 0, percent: 0 })])
  })

  it('rejects invalid input without persisting partial sessions or exercises', async () => {
    const bad = { ...strength, exercises: [...strength.exercises, { name: 'Invalid', sets: [{ weight: -2, reps: 0 }] }] }
    expect(await api('workouts', 'POST', bad, 400)).toMatchObject({ name: 'BadRequest' })
    expect(await api('workouts')).toEqual([])
    expect(await api('exercises')).toEqual([])
  })

  it('preserves the original session when PostgreSQL rejects a replacement after its old details are removed', async () => {
    const created = await api('workouts', 'POST', strength)
    await pool.query(`
      CREATE FUNCTION reject_test_insert() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Forced write failure for transaction test';
      END;
      $$;
      CREATE TRIGGER reject_test_insert BEFORE INSERT ON cardio_activities
      FOR EACH ROW EXECUTE FUNCTION reject_test_insert();
    `)
    try {
      await api('workouts/' + created.id, 'PUT', cardio, 500)
      expect(await api('workouts/' + created.id)).toEqual(created)
      expect((await pool.query('SELECT count(*)::int AS count FROM workout_sets')).rows[0].count).toBe(2)
      expect((await pool.query('SELECT count(*)::int AS count FROM cardio_activities')).rows[0].count).toBe(0)
    } finally {
      await pool.query('DROP TRIGGER reject_test_insert ON cardio_activities; DROP FUNCTION reject_test_insert()')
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
