CREATE TABLE users (
  id text PRIMARY KEY
);
INSERT INTO users VALUES ('demo');

CREATE TABLE user_preferences (
  user_id text PRIMARY KEY REFERENCES users(id),
  name text NOT NULL,
  weight text NOT NULL CHECK (weight IN ('kg','lb')),
  distance text NOT NULL CHECK (distance IN ('km','mi'))
);
INSERT INTO user_preferences VALUES ('demo','Demo Athlete','lb','mi');

CREATE TABLE exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES users(id),
  name text NOT NULL,
  normalized_name text GENERATED ALWAYS AS (lower(name)) STORED,
  UNIQUE (user_id, normalized_name),
  UNIQUE (user_id, id)
);

CREATE TABLE routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES users(id),
  name text NOT NULL,
  UNIQUE (user_id, id)
);

CREATE TABLE routine_exercises (
  user_id text NOT NULL,
  routine_id uuid NOT NULL,
  exercise_id uuid NOT NULL,
  position int NOT NULL CHECK (position >= 0),
  sets int NOT NULL CHECK (sets BETWEEN 1 AND 30),
  reps int NOT NULL CHECK (reps BETWEEN 1 AND 1000),
  weight double precision CHECK (weight BETWEEN 0 AND 1500),
  PRIMARY KEY (routine_id, position),
  FOREIGN KEY (user_id, routine_id) REFERENCES routines(user_id, id) ON DELETE CASCADE,
  FOREIGN KEY (user_id, exercise_id) REFERENCES exercises(user_id, id)
);

CREATE TABLE workouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES users(id),
  name text NOT NULL,
  date date NOT NULL,
  completed_time time(0),
  kind text NOT NULL CHECK (kind IN ('strength','cardio')),
  UNIQUE (user_id, id, kind)
);
CREATE INDEX workout_timeline ON workouts(user_id, date DESC);

CREATE TABLE workout_exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  workout_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'strength' CHECK (kind = 'strength'),
  exercise_id uuid NOT NULL,
  position int NOT NULL CHECK (position >= 0),
  UNIQUE (workout_id, position),
  FOREIGN KEY (user_id, workout_id, kind) REFERENCES workouts(user_id, id, kind) ON DELETE CASCADE,
  FOREIGN KEY (user_id, exercise_id) REFERENCES exercises(user_id, id)
);

CREATE TABLE workout_sets (
  workout_exercise_id uuid REFERENCES workout_exercises(id) ON DELETE CASCADE,
  position int CHECK (position >= 0),
  reps int NOT NULL CHECK (reps BETWEEN 1 AND 1000),
  weight double precision NOT NULL CHECK (weight BETWEEN 0 AND 1500),
  rpe double precision CHECK (rpe BETWEEN 1 AND 10),
  PRIMARY KEY (workout_exercise_id, position)
);

CREATE TABLE cardio_activities (
  workout_id uuid PRIMARY KEY,
  user_id text NOT NULL,
  kind text NOT NULL DEFAULT 'cardio' CHECK (kind = 'cardio'),
  activity text NOT NULL CHECK (activity IN ('running','walking','cycling','swimming')),
  distance double precision NOT NULL CHECK (distance > 0 AND distance <= 100000),
  duration double precision NOT NULL CHECK (duration > 0 AND duration <= 100000),
  intensity text NOT NULL CHECK (intensity IN ('easy','moderate','hard')),
  notes text,
  FOREIGN KEY (user_id, workout_id, kind) REFERENCES workouts(user_id, id, kind) ON DELETE CASCADE
);

CREATE TABLE goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES users(id),
  name text NOT NULL,
  kind text NOT NULL,
  target double precision NOT NULL CHECK (target > 0 AND target <= 100000),
  activity text,
  exercise_id uuid,
  start_date date,
  end_date date,
  FOREIGN KEY (user_id, exercise_id) REFERENCES exercises(user_id, id),
  CHECK (
    (kind = 'weekly' AND target = trunc(target) AND activity IS NULL AND exercise_id IS NULL AND start_date IS NULL AND end_date IS NULL)
    OR (kind = 'distance' AND activity IS NOT NULL AND activity IN ('running','cycling') AND exercise_id IS NULL AND start_date IS NOT NULL AND end_date IS NOT NULL AND start_date <= end_date)
    OR (kind = 'lift' AND target <= 1500 AND activity IS NULL AND exercise_id IS NOT NULL AND start_date IS NULL AND end_date IS NOT NULL)
  )
);

CREATE VIEW routine_records AS
SELECT r.user_id, r.id, jsonb_build_object('id', r.id, 'name', r.name, 'exercises', (
  SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'name', e.name, 'sets', re.sets, 'reps', re.reps, 'weight', re.weight)) ORDER BY re.position), '[]')
  FROM routine_exercises re JOIN exercises e ON e.id = re.exercise_id
  WHERE re.routine_id = r.id
)) AS data FROM routines r;

CREATE VIEW workout_records AS
SELECT w.user_id, w.id, w.date,
  jsonb_build_object('id', w.id, 'name', w.name, 'date', w.date, 'kind', w.kind) ||
  jsonb_strip_nulls(jsonb_build_object('time', left(w.completed_time::text, 5))) ||
  CASE WHEN w.kind = 'strength' THEN jsonb_build_object('exercises', (
    SELECT coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'sets', (
      SELECT coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'weight', ws.weight, 'reps', ws.reps, 'rpe', ws.rpe)) ORDER BY ws.position), '[]')
      FROM workout_sets ws WHERE ws.workout_exercise_id = we.id
    )) ORDER BY we.position), '[]')
    FROM workout_exercises we JOIN exercises e ON e.id = we.exercise_id WHERE we.workout_id = w.id
  )) ELSE jsonb_strip_nulls(jsonb_build_object('activity', c.activity, 'duration', c.duration,
    'distance', c.distance, 'intensity', c.intensity, 'notes', c.notes)) END AS data, w.completed_time
FROM workouts w LEFT JOIN cardio_activities c ON c.workout_id = w.id;

CREATE VIEW goal_records AS
SELECT g.user_id, g.id, jsonb_strip_nulls(jsonb_build_object(
  'id', g.id, 'name', g.name, 'kind', g.kind, 'target', g.target, 'activity', g.activity,
  'exercise', e.name, 'start', g.start_date, 'end', g.end_date
)) AS data FROM goals g LEFT JOIN exercises e ON e.id = g.exercise_id;
