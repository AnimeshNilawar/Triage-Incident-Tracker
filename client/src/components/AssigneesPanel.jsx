import { useState } from 'react';
import { updateIncident } from '../api/incidents';
import AssigneePicker from './AssigneePicker';
import Avatar from './Avatar';
import { useToast } from './Toast';

const sameEmails = (a, b) => a.length === b.length && a.every((email) => b.includes(email));

function AssignForm({ incident, onAssigned, onCancel }) {
  const toast = useToast();
  const current = incident.assignees.map((a) => a.email);
  const [picked, setPicked] = useState(current);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const changePicked = (emails) => {
    setPicked(emails);
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const updated = await updateIncident(incident._id, { assigneeEmails: picked });
      const names = updated.assignees.map((a) => a.name).join(', ');
      toast.success(names ? `Assigned to ${names}` : 'Incident unassigned');
      onAssigned(updated);
    } catch (err) {
      const fieldError = err.errors?.find((e) => e.field === 'assigneeEmails');
      if (fieldError) setError(fieldError.message);
      else toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="assign-form" onSubmit={submit} noValidate>
      <AssigneePicker
        teamId={incident.team._id}
        label="Assign to"
        selectedEmails={picked}
        error={error}
        onChange={changePicked}
      />
      <div className="form-actions">
        <button type="submit" className="btn btn-small" disabled={saving || sameEmails(picked, current)}>
          {saving ? 'Saving…' : 'Save assignees'}
        </button>
        <button type="button" className="btn btn-secondary btn-small" disabled={saving} onClick={onCancel}>
          Cancel
        </button>
        {picked.length > 1 && (
          <button
            type="button"
            className="btn btn-secondary btn-small"
            disabled={saving}
            onClick={() => changePicked([])}
          >
            Clear all
          </button>
        )}
      </div>
    </form>
  );
}

// Who is working on the incident. Render with a key made of the assignees, so
// the form closes when they change, here or by someone else.
export default function AssigneesPanel({ incident, canAssign, onAssigned }) {
  const [editing, setEditing] = useState(false);
  const { assignees } = incident;
  return (
    <section>
      <div className="panel-head">
        <h2>Assignees</h2>
        {canAssign && !editing && (
          <button
            type="button"
            className="link-btn"
            aria-label={assignees.length > 0 ? 'Change assignees' : 'Assign someone'}
            onClick={() => setEditing(true)}
          >
            {assignees.length > 0 ? 'Change' : 'Assign'}
          </button>
        )}
      </div>
      {editing ? (
        <AssignForm incident={incident} onAssigned={onAssigned} onCancel={() => setEditing(false)} />
      ) : (
        <>
          {assignees.length === 0 && <p className="muted empty-text">Nobody yet</p>}
          {assignees.length > 0 && (
            <ul className="people">
              {assignees.map((a) => (
                <li key={a._id}>
                  <Avatar name={a.name} />
                  <div>
                    {a.name}
                    <div className="muted">{a.email}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
