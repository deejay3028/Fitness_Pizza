// Validates API inputs and reads and writes fitness records and preferences in PostgreSQL.
import { randomUUID } from 'node:crypto'
import type { Pool, PoolClient } from 'pg'
import type { ZodType } from 'zod'
import {
  exerciseSchema, goalSchema, preferencesSchema, routineSchema, workoutSchema,
  type Goal, type Preferences, type Routine, type Saved, type Workout
} from '../../shared/model.js'
import { transaction } from './db.js'
import { ApiError } from './errors.js'

// The prototype serves one demo profile. Scope record queries to that owner.
const owner = 'demo'
type Queryable = Pool | PoolClient
type Table = 'exercises' | 'workouts' | 'routines' | 'goals'
type Input = { name: string }
// The views assemble normalized rows into the nested records returned by the API.
const tables = {
  exercises: "(SELECT user_id, id, jsonb_build_object('id', id, 'name', name) AS data FROM exercises) AS records",
  workouts: 'workout_records',
  routines: 'routine_records',
  goals: 'goal_records'
}

export function validate<T>(schema: ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data)
  if (!parsed.success) {
    throw new ApiError(400, parsed.error.issues.map(issue => issue.path.join('.') + ' — ' + issue.message).join('; '))
  }
  return parsed.data
}

function uuid(id: string) {
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(String(id))) {
    throw new ApiError(404, 'Record not found')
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
  // Callers wrap this replacement in a transaction. Clear old details before changing the workout kind.
  await db.query('DELETE FROM workout_exercises WHERE user_id=$1 AND workout_id=$2', [owner, id])
  await db.query('DELETE FROM cardio_activities WHERE user_id=$1 AND workout_id=$2', [owner, id])
  await db.query('UPDATE workouts SET date=$3, kind=$4, completed_time=COALESCE($5, completed_time) WHERE user_id=$1 AND id=$2',
    [owner, id, workout.date, workout.kind, workout.time])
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

// Each record service shares the same owner-scoped CRUD flow. The optional writer
// saves resource-specific details in the same transaction as the parent record.
export class Records<T extends Input> {
  constructor(
    protected pool: Pool, private table: Table, private schema: ZodType<T>,
    private details?: (db: Queryable, id: string, data: T) => Promise<void>
  ) {}

  async find() {
    const order = this.table === 'workouts' ? 'date DESC, completed_time DESC NULLS LAST, id' : "lower(data->>'name'), id"
    const result = await this.pool.query<{data: Saved<T>}>(
      'SELECT data FROM ' + tables[this.table] + ' WHERE user_id=$1 ORDER BY ' + order, [owner])
    return result.rows.map(row => row.data)
  }

  async get(id: string, db: Queryable = this.pool) {
    const result = await db.query<{data: Saved<T>}>(
      'SELECT data FROM ' + tables[this.table] + ' WHERE user_id=$1 AND id=$2', [owner, uuid(id)])
    if (!result.rows[0]) throw new ApiError(404, 'Record not found')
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
      return this.get(id, db)
    }))
  }

  protected parse(input: unknown) {
    return validate(this.schema, input)
  }

  async update(id: string, input: unknown) {
    const data = this.parse(input)
    return this.persist(() => transaction(this.pool, async db => {
      const result = await db.query('UPDATE ' + this.table + ' SET name=$3 WHERE user_id=$1 AND id=$2',
        [owner, uuid(id), data.name])
      if (!result.rowCount) throw new ApiError(404, 'Record not found')
      await this.details?.(db, String(id), data)
      return this.get(id, db)
    }))
  }

  async remove(id: string) {
    return this.persist(() => transaction(this.pool, async db => {
      const locked = await db.query('SELECT id FROM ' + this.table + ' WHERE user_id=$1 AND id=$2 FOR UPDATE', [owner, uuid(id)])
      if (!locked.rowCount) throw new ApiError(404, 'Record not found')
      const record = await this.get(id, db)
      await db.query('DELETE FROM ' + this.table + ' WHERE user_id=$1 AND id=$2', [owner, id])
      return record
    }))
  }

  private async persist<R>(operation: () => Promise<R>) {
    try {
      return await operation()
    } catch (error) {
      const code = (error as {code?: string}).code
      if (code === '23505') throw new ApiError(409, 'An exercise with that name already exists')
      if (code === '23503') throw new ApiError(409, 'This exercise is still referenced by a workout, routine, or goal')
      throw error
    }
  }
}

export class PreferencesService {
  constructor(private pool: Pool) {}

  async get(id: string) {
    if (id !== 'demo') throw new ApiError(404, 'Preferences not found')
    const { rows } = await this.pool.query<Preferences>('SELECT name,weight,distance FROM user_preferences WHERE user_id=$1', [owner])
    return rows[0]
  }

  async update(id: string, input: unknown) {
    if (id !== 'demo') throw new ApiError(404, 'Preferences not found')
    const data = validate(preferencesSchema, input)
    const { rows } = await this.pool.query<Preferences>(
      'UPDATE user_preferences SET name=$2,weight=$3,distance=$4 WHERE user_id=$1 RETURNING name,weight,distance',
      [owner, data.name, data.weight, data.distance])
    return rows[0]
  }
}

export function services(pool: Pool) {
  return {
    workouts: new Records(pool, 'workouts', workoutSchema, writeWorkout),
    routines: new Records(pool, 'routines', routineSchema, writeRoutine),
    goals: new Records(pool, 'goals', goalSchema, writeGoal),
    exercises: new Records(pool, 'exercises', exerciseSchema),
    preferences: new PreferencesService(pool)
  }
}
