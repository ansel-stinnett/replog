-- 002: reusable routine templates (backlog stories #9 and #10).
--
-- A routine is a saved plan: an ordered list of exercises with target sets,
-- reps and weight. It is deliberately separate from `workouts`, which record
-- what actually happened. Editing a routine must never rewrite history, and
-- deleting one must never delete the sessions performed from it.

CREATE TABLE routines (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),
  note       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Names are unique per user, compared case-insensitively, matching how
-- exercise names already behave.
CREATE UNIQUE INDEX routines_user_name_idx ON routines (user_id, lower(name));
CREATE INDEX routines_user_idx ON routines (user_id);

-- One row per exercise in a routine, in display order. Targets are a starting
-- point the user edits during the session, not a constraint on what they log.
CREATE TABLE routine_exercises (
  id            SERIAL PRIMARY KEY,
  routine_id    INTEGER NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
  exercise_id   INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  position      INTEGER NOT NULL CHECK (position >= 0),
  target_sets   INTEGER NOT NULL CHECK (target_sets >= 1 AND target_sets <= 50),
  target_reps   INTEGER NOT NULL CHECK (target_reps >= 0 AND target_reps <= 1000),
  target_weight NUMERIC(6, 2) NOT NULL CHECK (target_weight >= 0)
);
CREATE INDEX routine_exercises_routine_idx ON routine_exercises (routine_id);
CREATE INDEX routine_exercises_exercise_idx ON routine_exercises (exercise_id);
