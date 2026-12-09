import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Pool } from 'pg'
import { createApp } from '../src/app'
import { connect, migrate, sourceMigrations, transaction } from '../src/db'
import { services } from '../src/services'
import { defaultPreferences, type Cardio, type Goal, type Routine, type Strength } from '../../shared/model'

const id = '00000000-1111-4444-8888-999999999999'
const date = '2026-12-08'
const strength: Strength = { date, name: 'Strength', kind: 'strength', exercises: [
  { name: 'Bench', sets: [{ weight: 40, reps: 8 }, { weight: 45, reps: 6, rpe: 7 }] }
] }
const run: Cardio = { date, name: 'Run', kind: 'cardio', distance: 5, duration: 25, intensity: 'easy', activity: 'running' }
const routine: Routine = { name: 'Upper Body', exercises: [{ name: 'Bench', sets: 2, reps: 8, weight: 40 }] }
const weekly: Goal = { name: 'Two sessions', kind: 'weekly', target: 2 }

function setup() {
  const query = vi.fn(async (sql: string, _params?: unknown[]) => {
    void _params
    if (sql.includes('workout_records')) return { rows: [{ data: { ...run, id } }] }
    if (sql.includes('routine_records')) return { rows: [{ data: { ...routine, id } }] }
    if (sql.includes('goal_records')) return { rows: [{ data: { ...weekly, id } }] }
    if (sql.startsWith('SELECT name FROM schema_migrations')) return { rows: [] }
    if (sql.includes('exercises) AS records')) return { rows: [{ data: { name: 'Bench', id } }] }
    if (sql.includes('user_preferences')) return { rows: [defaultPreferences] }
    return { rows: [{ id }], rowCount: 1 }
  })
  const release = vi.fn()
  const pool = { query, connect: vi.fn(async () => ({ query, release })) } as unknown as Pool
  return { pool, query, release, api: services(pool) }
}

afterEach(() => vi.unstubAllEnvs())

describe('database helpers', () => {
  it('requires configuration and accepts either a URL or PG variables', async () => {
    vi.stubEnv('DATABASE_URL', undefined)
    vi.stubEnv('PGDATABASE', undefined)
    expect(() => connect()).toThrow('DATABASE_URL')
    await connect('postgres://localhost/fitness_pizza_test').end()
    vi.stubEnv('PGDATABASE', 'fitness_pizza_test')
    await connect().end()
  })

  it('commits migrations in one transaction, and skips applied versions', async () => {
    const { pool, query, release } = setup()
    await migrate(pool, sourceMigrations)
    expect(query).toHaveBeenCalledWith(expect.stringContaining('CREATE TABLE users'))
    expect(query).toHaveBeenCalledWith('INSERT INTO schema_migrations (name) VALUES ($1)', ['001_initial.sql'])
    expect(query.mock.calls.at(-1)).toEqual(['COMMIT'])
    expect(release).toHaveBeenCalledOnce()
    query.mockClear()
    query.mockImplementation(async sql => sql.includes('SELECT name') ? { rows: [{ name: '001_initial.sql' }] } : { rows: [] })
    await migrate(pool, sourceMigrations)
    expect(query).not.toHaveBeenCalledWith(expect.stringContaining('CREATE TABLE users'))
  })

  it('rolls back and releases a failing transaction', async () => {
    const { pool, query, release } = setup()
    await expect(transaction(pool, async () => { throw new Error('Interrupted') })).rejects.toThrow('Interrupted')
    expect(query.mock.calls.map(([sql]) => sql)).toEqual(['BEGIN', 'ROLLBACK'])
    expect(release).toHaveBeenCalledOnce()
  })
})

describe('Feathers services', () => {
  it('registers the REST resources', () => {
    const { pool } = setup()
    const app = createApp(pool)
    expect(Object.keys(app.services)).toEqual([
      'api/workouts', 'api/routines', 'api/exercises', 'api/goals', 'api/preferences',
      'api/routine-drafts', 'api/goal-progress', 'api/cardio-metrics'
    ])
  })

  it('writes strength sets and cardio details using owner parameters', async () => {
    const { query, api } = setup()
    await api.workouts.create(strength)
    const sets = query.mock.calls.filter(([sql]) => sql.startsWith('INSERT INTO workout_sets'))
    expect(sets.map(([, params]) => params?.slice(1))).toEqual([[0, 8, 40, undefined], [1, 6, 45, 7]])
    await api.workouts.update(id, run)
    expect(query).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM workout_exercises'), ['demo', id])
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO cardio_activities'),
      ['demo', id, 'running', 5, 25, 'easy', undefined])
    expect(await api.workouts.find()).toEqual([{ ...run, id }])
    await expect(api.workouts.get('bad-id')).rejects.toMatchObject({ code: 404 })
  })

  it('validates before persistence and returns clear errors for missing and conflicting records', async () => {
    const { query, api } = setup()
    await expect(api.workouts.create({ ...run, distance: -1 })).rejects.toMatchObject({ code: 400 })
    expect(query).not.toHaveBeenCalled()
    query.mockImplementation(async () => ({ rows: [], rowCount: 0 }))
    await expect(api.routines.get(id)).rejects.toMatchObject({ code: 404 })
    await expect(api.routines.update(id, routine)).rejects.toMatchObject({ code: 404 })
    await expect(api.routines.remove(id)).rejects.toMatchObject({ code: 404 })
    query.mockImplementation(async sql => {
      if (sql.includes('INSERT INTO exercises')) throw Object.assign(new Error(), { code: '23505' })
      if (sql.includes('DELETE FROM exercises')) throw Object.assign(new Error(), { code: '23503' })
      return { rows: [{ id, data: { name: 'Bench', id } }], rowCount: 1 }
    })
    await expect(api.exercises.create({ name: 'Bench' })).rejects.toMatchObject({ code: 409 })
    await expect(api.exercises.remove(id)).rejects.toMatchObject({ code: 409 })
  })

  it('computes draft, progress, and pace and restricts the preferences ID', async () => {
    const { api, query } = setup()
    await api.routines.create(routine)
    expect(await api.routineDrafts.get(id, { query: { date } })).toMatchObject({ ...strength, name: routine.name,
      exercises: [{ name: 'Bench', sets: [{ weight: 40, reps: 8 }, { weight: 40, reps: 8 }] }] })
    expect((await api.routineDrafts.get(id)).date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    await expect(api.routineDrafts.get(id, { query: { date: 'bad' } })).rejects.toMatchObject({ code: 400 })
    await api.goals.create(weekly)
    await api.goals.update(id, { kind: 'lift', name: 'Lift', exercise: 'Bench', target: 100, end: date })
    await api.goals.update(id, { kind: 'distance', name: 'Run', activity: 'running', target: 10, start: date, end: date })
    expect(await api.goalProgress.find({ query: { date } })).toEqual([{ ...weekly, id, current: 1, percent: 50 }])
    expect(await api.goalProgress.find()).toHaveLength(1)
    expect(await api.cardioMetrics.get(id)).toEqual({ pace: '8:03 / mi' })
    await expect(api.preferences.get('another')).rejects.toMatchObject({ code: 404 })
    await expect(api.preferences.update('another', defaultPreferences)).rejects.toMatchObject({ code: 404 })
    expect(await api.preferences.update('demo', defaultPreferences)).toEqual(defaultPreferences)
    expect(await api.routines.remove(id)).toMatchObject(routine)
    query.mockResolvedValue({ rows: [{ data: { ...strength, id } }] })
    await expect(api.cardioMetrics.get(id)).rejects.toMatchObject({ code: 404 })
  })
})
