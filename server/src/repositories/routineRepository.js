// Reusable routine templates (backlog stories #9 and #10).
//
// A routine is a plan; a workout is a record of what happened. They are kept
// deliberately separate: editing a routine must never rewrite past sessions,
// and deleting one must never remove the workouts performed from it. Starting
// a workout from a routine therefore copies values rather than referencing it.
//
// Every function takes userId and filters on it, the same convention the
// workout and exercise repositories use, so there is no code path that can
// return another user's routine.
const pool = require('../db/pool');
const exerciseRepository = require('./exerciseRepository');

async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function listForUser(userId) {
  const { rows } = await pool.query(
    `SELECT r.id, r.name, r.note,
            COALESCE(
              json_agg(json_build_object('name', e.name, 'targetSets', re.target_sets)
                ORDER BY re.position)
              FILTER (WHERE re.id IS NOT NULL), '[]') AS exercises
       FROM routines r
       LEFT JOIN routine_exercises re ON re.routine_id = r.id
       LEFT JOIN exercises e ON e.id = re.exercise_id
      WHERE r.user_id = $1
      GROUP BY r.id
      ORDER BY lower(r.name)`,
    [userId],
  );
  return rows;
}

// Scoped by user_id, so another user's id returns null and the route answers
// 404 rather than confirming the routine exists.
async function findForUser(userId, routineId, db = pool) {
  const { rows } = await db.query(
    `SELECT r.id, r.name, r.note,
            COALESCE(
              json_agg(json_build_object(
                'name', e.name,
                'targetSets', re.target_sets,
                'targetReps', re.target_reps,
                'targetWeight', re.target_weight)
                ORDER BY re.position)
              FILTER (WHERE re.id IS NOT NULL), '[]') AS exercises
       FROM routines r
       LEFT JOIN routine_exercises re ON re.routine_id = r.id
       LEFT JOIN exercises e ON e.id = re.exercise_id
      WHERE r.id = $1 AND r.user_id = $2
      GROUP BY r.id`,
    [routineId, userId],
  );
  return rows[0] || null;
}

async function insertExercises(client, userId, routineId, exercises) {
  for (const [position, ex] of exercises.entries()) {
    const exercise = await exerciseRepository.findOrCreate(userId, ex.name, client);
    await client.query(
      `INSERT INTO routine_exercises
         (routine_id, exercise_id, position, target_sets, target_reps, target_weight)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [routineId, exercise.id, position, ex.targetSets, ex.targetReps, ex.targetWeight],
    );
  }
}

async function create(userId, { name, note, exercises }) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      'INSERT INTO routines (user_id, name, note) VALUES ($1, $2, $3) RETURNING id',
      [userId, name, note],
    );
    await insertExercises(client, userId, rows[0].id, exercises);
    return findForUser(userId, rows[0].id, client);
  });
}

async function update(userId, routineId, { name, note, exercises }) {
  return withTransaction(async (client) => {
    const { rowCount } = await client.query(
      'UPDATE routines SET name = $1, note = $2, updated_at = now() WHERE id = $3 AND user_id = $4',
      [name, note, routineId, userId],
    );
    if (rowCount === 0) return null;
    // Replacing the rows wholesale is simpler than diffing, and the cascade
    // keeps it consistent. Routines are small, so the cost is irrelevant.
    await client.query('DELETE FROM routine_exercises WHERE routine_id = $1', [routineId]);
    await insertExercises(client, userId, routineId, exercises);
    return findForUser(userId, routineId, client);
  });
}

async function remove(userId, routineId) {
  const { rowCount } = await pool.query(
    'DELETE FROM routines WHERE id = $1 AND user_id = $2',
    [routineId, userId],
  );
  return rowCount > 0;
}

// Builds a routine from a workout the user already logged (story #9).
// Targets come from that session's heaviest set of each exercise, which is
// what a lifter means by "save this as my routine" — the working weight, not
// the warm-up.
async function fromWorkout(userId, workoutId, { name, note }) {
  const { rows } = await pool.query(
    `SELECT e.name,
            count(s.id)::int                       AS "targetSets",
            (array_agg(s.reps   ORDER BY s.weight DESC, s.reps DESC))[1] AS "targetReps",
            max(s.weight)                          AS "targetWeight",
            we.position
       FROM workouts w
       JOIN workout_exercises we ON we.workout_id = w.id
       JOIN exercises e ON e.id = we.exercise_id
       LEFT JOIN sets s ON s.workout_exercise_id = we.id
      WHERE w.id = $1 AND w.user_id = $2
      GROUP BY e.name, we.position
      ORDER BY we.position`,
    [workoutId, userId],
  );
  if (rows.length === 0) return null; // not their workout, or it has no exercises

  const exercises = rows.map((r) => ({
    name: r.name,
    targetSets: Math.max(1, r.targetSets),
    targetReps: r.targetReps ?? 0,
    targetWeight: r.targetWeight ?? 0,
  }));
  return create(userId, { name, note: note ?? null, exercises });
}

// Turns a routine into the shape the workout editor expects, so the client
// can prefill a new session from it (story #10). Values are copied, not
// linked: editing the routine later does not change a logged workout.
function toWorkoutDraft(routine) {
  return {
    note: routine.name,
    exercises: routine.exercises.map((ex) => ({
      name: ex.name,
      sets: Array.from({ length: ex.targetSets }, () => ({
        reps: ex.targetReps,
        weight: ex.targetWeight,
      })),
    })),
  };
}

module.exports = {
  listForUser,
  findForUser,
  create,
  update,
  remove,
  fromWorkout,
  toWorkoutDraft,
};
