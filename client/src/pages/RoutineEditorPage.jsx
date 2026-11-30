import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';

const blankExercise = () => ({ name: '', targetSets: '3', targetReps: '5', targetWeight: '' });

// Numbers arrive from the API as numbers and have to become strings for
// controlled inputs; the server parses them back on save.
const toForm = (r) => ({
  name: r.name,
  note: r.note || '',
  exercises: r.exercises.map((e) => ({
    name: e.name,
    targetSets: String(e.targetSets),
    targetReps: String(e.targetReps),
    targetWeight: String(e.targetWeight),
  })),
});

export default function RoutineEditorPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [form, setForm] = useState(
    isEdit ? null : { name: '', note: '', exercises: [blankExercise()] },
  );
  const [knownExercises, setKnownExercises] = useState([]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.listExercises().then((d) => setKnownExercises(d.exercises)).catch(() => {});
    if (isEdit) api.getRoutine(id).then((d) => setForm(toForm(d.routine))).catch(setError);
  }, [id, isEdit]);

  if (error?.status === 404) {
    return (
      <div className="empty">
        <p className="empty-title">Routine not found</p>
        <p>It may have been deleted.</p>
        <Link to="/routines" className="btn">Back to routines</Link>
      </div>
    );
  }
  if (!form) return <p className="status">Loading routine…</p>;

  const fieldErr = (key) => error?.fields?.[key];
  const updateExercise = (i, patch) =>
    setForm((f) => ({ ...f, exercises: f.exercises.map((e, idx) => (idx === i ? { ...e, ...patch } : e)) }));

  async function onSave(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (isEdit) await api.updateRoutine(id, form);
      else await api.createRoutine(form);
      navigate('/routines');
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSave} noValidate className="editor">
      <div className="page-head">
        <h1>{isEdit ? 'Edit routine' : 'New routine'}</h1>
      </div>
      {error && !error.fields && <p className="alert" role="alert">{error.message}</p>}

      <div className="editor-meta">
        <label className="field grow">
          <span className="field-label">Name</span>
          <input
            type="text" value={form.name} maxLength={80} placeholder="Upper A"
            onChange={(ev) => setForm({ ...form, name: ev.target.value })}
            aria-invalid={Boolean(fieldErr('name'))}
          />
          {fieldErr('name') && <span className="field-error">{fieldErr('name')}</span>}
        </label>
      </div>

      <datalist id="exercise-names">
        {knownExercises.map((e) => <option key={e.id} value={e.name} />)}
      </datalist>

      {fieldErr('exercises') && <p className="field-error">{fieldErr('exercises')}</p>}

      <ol className="exercise-list">
        {form.exercises.map((ex, i) => (
          <li key={i} className="exercise">
            <div className="exercise-head">
              <label className="field grow">
                <span className="sr-only">Exercise {i + 1} name</span>
                <input
                  type="text" className="exercise-name" list="exercise-names" placeholder="Exercise name"
                  value={ex.name} onChange={(ev) => updateExercise(i, { name: ev.target.value })}
                  aria-invalid={Boolean(fieldErr(`exercises[${i}].name`))}
                />
                {fieldErr(`exercises[${i}].name`) && (
                  <span className="field-error">{fieldErr(`exercises[${i}].name`)}</span>
                )}
              </label>
              {form.exercises.length > 1 && (
                <button
                  type="button" className="btn ghost small"
                  onClick={() => setForm((f) => ({ ...f, exercises: f.exercises.filter((_, idx) => idx !== i) }))}
                  aria-label={`Remove ${ex.name || `exercise ${i + 1}`}`}
                >
                  Remove
                </button>
              )}
            </div>

            <div className="targets">
              <label className="field">
                <span className="field-label">Sets</span>
                <input
                  type="number" inputMode="numeric" min="1" max="50" value={ex.targetSets}
                  onChange={(ev) => updateExercise(i, { targetSets: ev.target.value })}
                  aria-invalid={Boolean(fieldErr(`exercises[${i}].targetSets`))}
                />
              </label>
              <label className="field">
                <span className="field-label">Reps</span>
                <input
                  type="number" inputMode="numeric" min="0" value={ex.targetReps}
                  onChange={(ev) => updateExercise(i, { targetReps: ev.target.value })}
                  aria-invalid={Boolean(fieldErr(`exercises[${i}].targetReps`))}
                />
              </label>
              <label className="field">
                <span className="field-label">Weight (lb)</span>
                <input
                  type="number" inputMode="decimal" min="0" step="2.5" value={ex.targetWeight}
                  onChange={(ev) => updateExercise(i, { targetWeight: ev.target.value })}
                  aria-invalid={Boolean(fieldErr(`exercises[${i}].targetWeight`))}
                />
              </label>
            </div>
            {['targetSets', 'targetReps', 'targetWeight'].some((k) => fieldErr(`exercises[${i}].${k}`)) && (
              <p className="field-error">Sets must be 1 or more; reps and weight zero or more.</p>
            )}
          </li>
        ))}
      </ol>

      <button
        type="button" className="btn block dashed"
        onClick={() => setForm((f) => ({ ...f, exercises: [...f.exercises, blankExercise()] }))}
      >
        Add exercise
      </button>

      <div className="editor-actions">
        <Link to="/routines" className="btn ghost">Cancel</Link>
        <button type="submit" className="btn primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save routine'}
        </button>
      </div>
    </form>
  );
}
