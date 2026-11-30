// Backlog stories #9 and #10: save a session as a reusable routine, and
// start a new workout prefilled from one.
const { pool, request, app, resetDb, registeredAgent, sampleWorkout } = require('./helpers');

let agent;

const pushDay = (performedOn = '2026-11-01') =>
  sampleWorkout({
    performedOn,
    note: 'Push day',
    exercises: [
      { name: 'Bench Press', sets: [{ reps: 10, weight: 135 }, { reps: 5, weight: 185 }, { reps: 5, weight: 185 }] },
      { name: 'Overhead Press', sets: [{ reps: 8, weight: 95 }] },
    ],
  });

const simpleRoutine = (over = {}) => ({
  name: 'Upper A',
  note: 'Heavy pressing',
  exercises: [
    { name: 'Bench Press', targetSets: 3, targetReps: 5, targetWeight: 185 },
    { name: 'Barbell Row', targetSets: 3, targetReps: 8, targetWeight: 135 },
  ],
  ...over,
});

beforeEach(async () => {
  await resetDb();
  agent = await registeredAgent();
});
afterAll(() => pool.end());

describe('creating a routine from scratch', () => {
  test('saves the exercises in order with their targets', async () => {
    const res = await agent.post('/api/routines').send(simpleRoutine());
    expect(res.status).toBe(201);
    expect(res.headers.location).toMatch(/\/api\/routines\/\d+/);
    expect(res.body.routine.name).toBe('Upper A');
    expect(res.body.routine.exercises).toEqual([
      { name: 'Bench Press', targetSets: 3, targetReps: 5, targetWeight: 185 },
      { name: 'Barbell Row', targetSets: 3, targetReps: 8, targetWeight: 135 },
    ]);
  });

  test('appears in the list', async () => {
    await agent.post('/api/routines').send(simpleRoutine());
    const res = await agent.get('/api/routines');
    expect(res.body.routines).toHaveLength(1);
    expect(res.body.routines[0].exercises).toEqual([
      { name: 'Bench Press', targetSets: 3 },
      { name: 'Barbell Row', targetSets: 3 },
    ]);
  });

  test('rejects a routine with no name', async () => {
    const res = await agent.post('/api/routines').send(simpleRoutine({ name: '  ' }));
    expect(res.status).toBe(400);
    expect(res.body.fields.name).toMatch(/name/i);
  });

  test('rejects a routine with no exercises', async () => {
    const res = await agent.post('/api/routines').send(simpleRoutine({ exercises: [] }));
    expect(res.status).toBe(400);
    expect(res.body.fields.exercises).toMatch(/at least one/i);
  });

  test('rejects out-of-range targets', async () => {
    const res = await agent.post('/api/routines').send(
      simpleRoutine({ exercises: [{ name: 'Bench Press', targetSets: 0, targetReps: -1, targetWeight: 99999 }] }),
    );
    expect(res.status).toBe(400);
    expect(res.body.fields['exercises[0].targetSets']).toBeDefined();
    expect(res.body.fields['exercises[0].targetReps']).toBeDefined();
    expect(res.body.fields['exercises[0].targetWeight']).toBeDefined();
  });

  test('a duplicate name is a field error, not a 500', async () => {
    await agent.post('/api/routines').send(simpleRoutine());
    const res = await agent.post('/api/routines').send(simpleRoutine({ name: 'upper a' }));
    expect(res.status).toBe(400);
    expect(res.body.fields.name).toMatch(/already have a routine/i);
  });

  test('two users may each have a routine of the same name', async () => {
    await agent.post('/api/routines').send(simpleRoutine());
    const bob = await registeredAgent('bob@example.test');
    const res = await bob.post('/api/routines').send(simpleRoutine());
    expect(res.status).toBe(201);
  });
});

describe('saving a logged workout as a routine (story #9)', () => {
  async function loggedWorkoutId() {
    const { body } = await agent.post('/api/workouts').send(pushDay());
    return body.workout.id;
  }

  test('copies the exercises, using the heaviest set as the target', async () => {
    const workoutId = await loggedWorkoutId();
    const res = await agent
      .post('/api/routines')
      .send({ workoutId, name: 'Push day' });

    expect(res.status).toBe(201);
    // Bench had three sets; the working weight was 185x5, not the 135x10 warm-up.
    expect(res.body.routine.exercises).toEqual([
      { name: 'Bench Press', targetSets: 3, targetReps: 5, targetWeight: 185 },
      { name: 'Overhead Press', targetSets: 1, targetReps: 8, targetWeight: 95 },
    ]);
  });

  test('the saved routine is independent of the workout it came from', async () => {
    const workoutId = await loggedWorkoutId();
    const { body } = await agent.post('/api/routines').send({ workoutId, name: 'Push day' });

    // Deleting the source session must not delete the routine: a plan outlives
    // the session that inspired it.
    expect((await agent.delete(`/api/workouts/${workoutId}`)).status).toBe(204);

    const res = await agent.get(`/api/routines/${body.routine.id}`);
    expect(res.status).toBe(200);
    expect(res.body.routine.exercises).toHaveLength(2);
  });

  test("another user's workout id returns 404 and copies nothing", async () => {
    const workoutId = await loggedWorkoutId();
    const bob = await registeredAgent('bob@example.test');

    const res = await bob.post('/api/routines').send({ workoutId, name: 'Stolen' });
    expect(res.status).toBe(404);
    expect((await bob.get('/api/routines')).body.routines).toEqual([]);
  });

  test('a missing workout id is a field error', async () => {
    const res = await agent.post('/api/routines').send({ workoutId: 'abc', name: 'X' });
    expect(res.status).toBe(400);
    expect(res.body.fields.workoutId).toBeDefined();
  });
});

describe('starting a workout from a routine (story #10)', () => {
  test('the draft expands targets into one set per target set', async () => {
    const { body } = await agent.post('/api/routines').send(simpleRoutine());
    const res = await agent.get(`/api/routines/${body.routine.id}/draft`);

    expect(res.status).toBe(200);
    expect(res.body.draft.note).toBe('Upper A');
    expect(res.body.draft.exercises[0]).toEqual({
      name: 'Bench Press',
      sets: [
        { reps: 5, weight: 185 },
        { reps: 5, weight: 185 },
        { reps: 5, weight: 185 },
      ],
    });
  });

  test('a draft can be logged as a real workout unchanged', async () => {
    const { body } = await agent.post('/api/routines').send(simpleRoutine());
    const { body: drafted } = await agent.get(`/api/routines/${body.routine.id}/draft`);

    const created = await agent
      .post('/api/workouts')
      .send({ performedOn: '2026-11-20', ...drafted.draft });

    expect(created.status).toBe(201);
    const detail = await agent.get(`/api/workouts/${created.body.workout.id}`);
    expect(detail.body.workout.exercises[0].sets).toHaveLength(3);
    expect(detail.body.workout.exercises[0].sets[0]).toMatchObject({ reps: 5, weight: 185 });
  });

  test('editing the routine afterwards does not change the logged workout', async () => {
    const { body } = await agent.post('/api/routines').send(simpleRoutine());
    const { body: drafted } = await agent.get(`/api/routines/${body.routine.id}/draft`);
    const { body: logged } = await agent
      .post('/api/workouts')
      .send({ performedOn: '2026-11-20', ...drafted.draft });

    await agent.put(`/api/routines/${body.routine.id}`).send(
      simpleRoutine({ exercises: [{ name: 'Bench Press', targetSets: 5, targetReps: 3, targetWeight: 225 }] }),
    );

    const detail = await agent.get(`/api/workouts/${logged.workout.id}`);
    expect(detail.body.workout.exercises[0].sets).toHaveLength(3);
    expect(detail.body.workout.exercises[0].sets[0].weight).toBe(185);
  });
});

describe('editing and deleting routines', () => {
  test('an update replaces the exercise list', async () => {
    const { body } = await agent.post('/api/routines').send(simpleRoutine());
    const res = await agent.put(`/api/routines/${body.routine.id}`).send(
      simpleRoutine({ name: 'Upper B', exercises: [{ name: 'Incline Press', targetSets: 4, targetReps: 6, targetWeight: 155 }] }),
    );

    expect(res.status).toBe(200);
    expect(res.body.routine.name).toBe('Upper B');
    expect(res.body.routine.exercises).toEqual([
      { name: 'Incline Press', targetSets: 4, targetReps: 6, targetWeight: 155 },
    ]);
  });

  test('deleting a routine leaves the workouts performed from it alone', async () => {
    const { body } = await agent.post('/api/routines').send(simpleRoutine());
    const { body: drafted } = await agent.get(`/api/routines/${body.routine.id}/draft`);
    const { body: logged } = await agent
      .post('/api/workouts')
      .send({ performedOn: '2026-11-20', ...drafted.draft });

    expect((await agent.delete(`/api/routines/${body.routine.id}`)).status).toBe(204);
    expect((await agent.get(`/api/routines/${body.routine.id}`)).status).toBe(404);
    expect((await agent.get(`/api/workouts/${logged.workout.id}`)).status).toBe(200);
  });

  test('deleting something already deleted is a 404, not a crash', async () => {
    const { body } = await agent.post('/api/routines').send(simpleRoutine());
    await agent.delete(`/api/routines/${body.routine.id}`);
    expect((await agent.delete(`/api/routines/${body.routine.id}`)).status).toBe(404);
  });
});

describe('routines are private to their owner (story #6)', () => {
  let routineId;

  beforeEach(async () => {
    const { body } = await agent.post('/api/routines').send(simpleRoutine());
    routineId = body.routine.id;
  });

  test("another user's routine is reported as missing, not forbidden", async () => {
    const bob = await registeredAgent('bob@example.test');
    for (const res of [
      await bob.get(`/api/routines/${routineId}`),
      await bob.get(`/api/routines/${routineId}/draft`),
      await bob.put(`/api/routines/${routineId}`).send(simpleRoutine({ name: 'Hijacked' })),
      await bob.delete(`/api/routines/${routineId}`),
    ]) {
      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toMatch(/Bench Press|Upper A/);
    }
  });

  test('a failed update leaves the original untouched', async () => {
    const bob = await registeredAgent('bob@example.test');
    await bob.put(`/api/routines/${routineId}`).send(simpleRoutine({ name: 'Hijacked' }));

    const mine = await agent.get(`/api/routines/${routineId}`);
    expect(mine.body.routine.name).toBe('Upper A');
  });

  test("one user's list never includes another's routines", async () => {
    const bob = await registeredAgent('bob@example.test');
    expect((await bob.get('/api/routines')).body.routines).toEqual([]);
  });

  test('every routine endpoint requires a session', async () => {
    for (const res of [
      await request(app).get('/api/routines'),
      await request(app).get(`/api/routines/${routineId}`),
      await request(app).post('/api/routines').send(simpleRoutine()),
      await request(app).delete(`/api/routines/${routineId}`),
    ]) {
      expect(res.status).toBe(401);
    }
  });
});
