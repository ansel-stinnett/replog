const express = require('express');
const routines = require('../repositories/routineRepository');
const {
  validateRoutine,
  validateRoutineFromWorkout,
  parseId,
} = require('../validation');

const router = express.Router();
// A routine belonging to someone else is reported as missing rather than
// forbidden, so the response cannot be used to discover which ids exist.
const NOT_FOUND = { error: 'Routine not found.' };
const INVALID = (fields) => ({ error: 'Check the highlighted fields.', fields });

// A unique-violation on (user_id, lower(name)) is a user mistake, not a
// server fault, so it is reported against the name field.
const DUPLICATE_NAME = '23505';
function asFieldError(err) {
  if (err && err.code === DUPLICATE_NAME) {
    return { name: 'You already have a routine with that name.' };
  }
  return null;
}

router.get('/', async (req, res) => {
  res.json({ routines: await routines.listForUser(req.userId) });
});

router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const routine = id && (await routines.findForUser(req.userId, id));
  if (!routine) return res.status(404).json(NOT_FOUND);
  return res.json({ routine });
});

// Prefill data for starting a new workout from this routine (story #10).
// The client could derive this itself, but doing it here keeps one definition
// of what "start from routine" means and lets the editor stay generic.
router.get('/:id/draft', async (req, res) => {
  const id = parseId(req.params.id);
  const routine = id && (await routines.findForUser(req.userId, id));
  if (!routine) return res.status(404).json(NOT_FOUND);
  return res.json({ draft: routines.toWorkoutDraft(routine) });
});

// Create a routine, either from scratch or from a workout already logged.
// `workoutId` in the body selects the second form (story #9).
router.post('/', async (req, res, next) => {
  try {
    if (req.body && req.body.workoutId !== undefined) {
      const { value, errors } = validateRoutineFromWorkout(req.body);
      if (errors) return res.status(400).json(INVALID(errors));

      const routine = await routines.fromWorkout(req.userId, value.workoutId, value);
      // Null means the workout is not this user's, or has no exercises to
      // copy. Either way there is nothing to report but "not found".
      if (!routine) return res.status(404).json({ error: 'Workout not found.' });
      return res.status(201).location(`/api/routines/${routine.id}`).json({ routine });
    }

    const { value, errors } = validateRoutine(req.body);
    if (errors) return res.status(400).json(INVALID(errors));
    const routine = await routines.create(req.userId, value);
    return res.status(201).location(`/api/routines/${routine.id}`).json({ routine });
  } catch (err) {
    const fields = asFieldError(err);
    if (fields) return res.status(400).json(INVALID(fields));
    return next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(404).json(NOT_FOUND);

    const { value, errors } = validateRoutine(req.body);
    if (errors) return res.status(400).json(INVALID(errors));

    const routine = await routines.update(req.userId, id, value);
    if (!routine) return res.status(404).json(NOT_FOUND);
    return res.json({ routine });
  } catch (err) {
    const fields = asFieldError(err);
    if (fields) return res.status(400).json(INVALID(fields));
    return next(err);
  }
});

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const removed = id && (await routines.remove(req.userId, id));
  if (!removed) return res.status(404).json(NOT_FOUND);
  return res.status(204).end();
});

module.exports = router;
