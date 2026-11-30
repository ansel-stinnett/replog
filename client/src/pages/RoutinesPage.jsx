import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';

// Backlog stories #9 and #10. A routine is a saved plan; starting one creates
// a normal workout prefilled from it, which the user then edits as they lift.
export default function RoutinesPage() {
  const [routines, setRoutines] = useState(null);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    api.listRoutines().then((d) => setRoutines(d.routines)).catch(setError);
  }, []);

  async function onDelete(routine) {
    if (!window.confirm(`Delete the routine "${routine.name}"? Workouts you already logged from it are kept.`)) return;
    try {
      await api.deleteRoutine(routine.id);
      setRoutines((rs) => rs.filter((r) => r.id !== routine.id));
    } catch (err) {
      setError(err);
    }
  }

  if (error) return <p className="alert" role="alert">{error.message}</p>;
  if (!routines) return <p className="status">Loading routines…</p>;

  return (
    <section>
      <div className="page-head">
        <h1>Routines</h1>
      </div>

      {routines.length === 0 ? (
        <div className="empty">
          <p className="empty-title">No routines yet</p>
          <p>
            A routine is a workout you repeat. Log a session, then choose
            <strong> Save as routine</strong> to reuse it — or build one from scratch.
          </p>
          <Link to="/routines/new" className="btn primary">Create a routine</Link>
        </div>
      ) : (
        <>
          <ul className="routines">
            {routines.map((r) => (
              <li key={r.id} className="routine">
                <div className="routine-body">
                  <p className="routine-name">{r.name}</p>
                  <p className="routine-summary">
                    {r.exercises.length === 0
                      ? 'No exercises'
                      : r.exercises.map((e) => `${e.name} ×${e.targetSets}`).join(', ')}
                  </p>
                </div>
                <div className="routine-actions">
                  <button
                    type="button"
                    className="btn primary small"
                    onClick={() => navigate(`/workouts/new?routine=${r.id}`)}
                  >
                    Start
                  </button>
                  <Link to={`/routines/${r.id}`} className="btn ghost small">Edit</Link>
                  <button type="button" className="btn ghost small" onClick={() => onDelete(r)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <Link to="/routines/new" className="btn block dashed">Create a routine</Link>
        </>
      )}
    </section>
  );
}
