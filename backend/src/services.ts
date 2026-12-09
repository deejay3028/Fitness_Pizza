import { randomUUID } from 'node:crypto'
import { BadRequest, Conflict, NotFound } from '@feathersjs/errors'
import type { Id, Params } from '@feathersjs/feathers'
import type { Pool, PoolClient } from 'pg'
import type { ZodType } from 'zod'
import {
  exerciseSchema, goalSchema, preferencesSchema, routineSchema, workoutSchema,
  type Goal, type Preferences, type Routine, type Saved, type Workout
} from '../../shared/model.js'
import { fromRoutine, goalProgress, localDate, pace } from '../../shared/metrics.js'
import { transaction } from './db.js'

const owner = 'demo'
type Queryable = Pool | PoolClient
type Table = 'exercises' | 'workouts' | 'routines' | 'goals'
type Input = { name: string }
const tables = {
  exercises: "(SELECT user_id, id, jsonb_build_object('id', id, 'name', name) AS data FROM exercises) AS records",
  workouts: 'workout_records',
  routines: 'routine_records',
  goals: 'goal_records'
}

export function validate<T>(schema: ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data)
  if (!parsed.success) {
    throw new BadRequest(parsed.error.issues.map(issue => issue.path.join('.') + ' — ' + issue.message).join('; '))
  }
  return parsed.data
}

function uuid(id: Id) {
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(String(id))) {
    throw new NotFound('Record not found')
  }
  return id
}

async function exerciseId(db: Queryable, name: string) {
  const result = await db.query<{id: string}>(`
    INSERT INTO exercises(user_id, name) VALUES ($1, $2)
    ON CONFLICT (user_id, normalized_name) DO UPDATE SET name = exercises.name RETURNING id
  `, [owner, name])
  return result.rows[0].id
}

export async function writeWorkout(db: Queryable, id: string, workout: Workout) {
  await db.query('DELETE FROM workout_exercises WHERE user_id=$1 AND workout_id=$2', [owner, id])
  await db.query('DELETE FROM cardio_activities WHERE user_id=$1 AND workout_id=$2', [owner, id])
  await db.query('UPDATE workouts SET date=$3, kind=$4 WHERE user_id=$1 AND id=$2', [owner, id, workout.date, workout.kind])
  if (workout.kind === 'cardio') {
    await db.query(`INSERT INTO cardio_activities(user_id,workout_id,activity,distance,duration,intensity,notes)
      VALUES($1,$2,$3,$4,$5,$6,$7)`,
    [owner, id, workout.activity, workout.distance, workout.duration, workout.intensity, workout.notes])
    return
  }

  for (const [position, exercise] of workout.exercises.entries()) {
    const exerciseKey = randomUUID()
    await db.query(`INSERT INTO workout_exercises(id,user_id,workout_id,exercise_id,position) VALUES($1,$2,$3,$4,$5)`,
      [exerciseKey, owner, id, await exerciseId(db, exercise.name), position])
    for (const [index, set] of exercise.sets.entries()) {
      await db.query('INSERT INTO workout_sets VALUES($1,$2,$3,$4,$5)', [exerciseKey, index, set.reps, set.weight, set.rpe])
    }
  }
}

export async function writeRoutine(db: Queryable, id: string, routine: Routine) {
  await db.query('DELETE FROM routine_exercises WHERE user_id=$1 AND routine_id=$2', [owner, id])
  for (const [position, exercise] of routine.exercises.entries()) {
    await db.query(`INSERT INTO routine_exercises(user_id,routine_id,exercise_id,position,sets,reps,weight)
      VALUES($1,$2,$3,$4,$5,$6,$7)`,
    [owner, id, await exerciseId(db, exercise.name), position, exercise.sets, exercise.reps, exercise.weight])
  }
}

export async function writeGoal(db: Queryable, id: string, goal: Goal) {
  await db.query(`UPDATE goals SET kind=$3,target=$4,activity=$5,exercise_id=$6,start_date=$7,end_date=$8
    WHERE user_id=$1 AND id=$2`, [owner, id, goal.kind, goal.target,
    goal.kind === 'distance' ? goal.activity : null,
    goal.kind === 'lift' ? await exerciseId(db, goal.exercise) : null,
    goal.kind === 'distance' ? goal.start : null,
    goal.kind === 'weekly' ? null : goal.end])
}

export class Records<T extends Input> {
  constructor(
    protected pool: Pool, private table: Table, private schema: ZodType<T>,
    private details?: (db: Queryable, id: string, data: T) => Promise<void>
  ) {}

  async find() {
    const order = this.table === 'workouts' ? 'date DESC, id' : "lower(data->>'name'), id"
    const result = await this.pool.query<{data: Saved<T>}>(
      'SELECT data FROM ' + tables[this.table] + ' WHERE user_id=$1 ORDER BY ' + order, [owner])
    return result.rows.map(row => row.data)
  }

  async get(id: Id, _params?: Params, db: Queryable = this.pool) {
    void _params
    const result = await db.query<{data: Saved<T>}>(
      'SELECT data FROM ' + tables[this.table] + ' WHERE user_id=$1 AND id=$2', [owner, uuid(id)])
    if (!result.rows[0]) throw new NotFound('Record not found')
    return result.rows[0].data
  }

  async create(input: unknown) {
    const data = this.parse(input)
    return this.persist(() => transaction(this.pool, async db => {
      const id = randomUUID()
      if (this.table === 'workouts') {
        const workout = workoutSchema.parse(data)
        await db.query('INSERT INTO workouts(id,user_id,name,date,kind) VALUES($1,$2,$3,$4,$5)',
          [id, owner, workout.name, workout.date, workout.kind])
      } else if (this.table === 'goals') {
        await db.query("INSERT INTO goals(id,user_id,name,kind,target) VALUES($1,$2,$3,'weekly',1)", [id, owner, data.name])
      } else {
        await db.query('INSERT INTO ' + this.table + ' (id,user_id,name) VALUES($1,$2,$3)', [id, owner, data.name])
      }
      await this.details?.(db, id, data)
      return this.get(id, undefined, db)
    }))
  }

  protected parse(input: unknown) {
    return validate(this.schema, input)
  }

  async update(id: Id, input: unknown) {
    const data = this.parse(input)
    return this.persist(() => transaction(this.pool, async db => {
      const result = await db.query('UPDATE ' + this.table + ' SET name=$3 WHERE user_id=$1 AND id=$2',
        [owner, uuid(id), data.name])
      if (!result.rowCount) throw new NotFound('Record not found')
      await this.details?.(db, String(id), data)
      return this.get(id, undefined, db)
    }))
  }

  async remove(id: Id) {
    return this.persist(() => transaction(this.pool, async db => {
      const locked = await db.query('SELECT id FROM ' + this.table + ' WHERE user_id=$1 AND id=$2 FOR UPDATE', [owner, uuid(id)])
      if (!locked.rowCount) throw new NotFound('Record not found')
      const record = await this.get(id, undefined, db)
      await db.query('DELETE FROM ' + this.table + ' WHERE user_id=$1 AND id=$2', [owner, id])
      return record
    }))
  }

  private async persist<R>(operation: () => Promise<R>) {
    try {
      return await operation()
    } catch (error) {
      const code = (error as {code?: string}).code
      if (code === '23505') throw new Conflict('An exercise with that name already exists')
      if (code === '23503') throw new Conflict('This exercise is still referenced by a workout, routine, or goal')
      throw error
    }
  }
}

export class PreferencesService {
  constructor(private pool: Pool) {}

  async get(id: Id) {
    if (id !== 'demo') throw new NotFound('Preferences not found')
    const { rows } = await this.pool.query<Preferences>('SELECT name,weight,distance FROM user_preferences WHERE user_id=$1', [owner])
    return rows[0]
  }

  async update(id: Id, input: unknown) {
    if (id !== 'demo') throw new NotFound('Preferences not found')
    const data = validate(preferencesSchema, input)
    const { rows } = await this.pool.query<Preferences>(
      'UPDATE user_preferences SET name=$2,weight=$3,distance=$4 WHERE user_id=$1 RETURNING name,weight,distance',
      [owner, data.name, data.weight, data.distance])
    return rows[0]
  }
}

export function services(pool: Pool) {
  const workouts = new Records(pool, 'workouts', workoutSchema, writeWorkout)
  const routines = new Records(pool, 'routines', routineSchema, writeRoutine)
  const exercises = new Records(pool, 'exercises', exerciseSchema)
  const preferences = new PreferencesService(pool)
  const goals = new Records(pool, 'goals', goalSchema, writeGoal)
  return {
    workouts, routines, exercises, preferences, goals,
    routineDrafts: {
      async get(id: Id, params?: Params) {
        const date = validate(workoutSchema.options[0].shape.date, params?.query?.date ?? localDate())
        return fromRoutine(await routines.get(id), date)
      }
    },
    goalProgress: {
      async find(params?: Params) {
        const date = validate(workoutSchema.options[0].shape.date, params?.query?.date ?? localDate())
        const [targets, history] = await Promise.all([goals.find(), workouts.find()])
        return targets.map(goal => ({ ...goal, ...goalProgress(goal, history, date) }))
      }
    },
    cardioMetrics: {
      async get(id: Id) {
        const workout = await workouts.get(id)
        if (workout.kind !== 'cardio') throw new NotFound('Cardio workout not found')
        const settings = await preferences.get(owner)
        return { pace: pace(workout.duration, workout.distance, settings.distance, workout.activity) }
      }
    }
  }
}
