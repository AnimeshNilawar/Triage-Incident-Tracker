import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Can from '../components/Can';
import FormField from '../components/FormField';
import { useToast } from '../components/Toast';
import { createTeam, listTeams } from '../api/teams';
import { ROLE_LABELS } from '../utils/permissions';
import { toFieldErrors } from '../utils/formErrors';

const EMPTY_TEAM = { name: '', description: '', teamLeadEmail: '' };

function CreateTeamForm({ onCreated, onCancel }) {
  const toast = useToast();
  const [values, setValues] = useState(EMPTY_TEAM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const clientErrors = {};
    if (values.name.trim().length < 2) clientErrors.name = 'Name must be at least 2 characters';
    if (!values.teamLeadEmail.trim()) clientErrors.teamLeadEmail = 'Enter the email of the team’s first Team Lead';
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    setSaving(true);
    try {
      const team = await createTeam(values);
      toast.success(`Team ${team.name} created`);
      onCreated();
    } catch (err) {
      const fieldErrors = toFieldErrors(err.errors);
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="card" onSubmit={handleSubmit} noValidate>
      <h2>New team</h2>
      <FormField label="Name" name="name" value={values.name} onChange={handleChange} error={errors.name} />
      <FormField
        label="Description"
        name="description"
        value={values.description}
        onChange={handleChange}
        error={errors.description}
      />
      <FormField
        label="First Team Lead’s email"
        name="teamLeadEmail"
        type="email"
        placeholder="name@company.com"
        value={values.teamLeadEmail}
        onChange={handleChange}
        error={errors.teamLeadEmail}
      />
      <div className="form-actions">
        <button type="submit" className="btn" disabled={saving}>
          {saving ? 'Creating…' : 'Create team'}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function TeamsPage() {
  const toast = useToast();
  const [teams, setTeams] = useState(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    listTeams()
      .then(setTeams)
      .catch((err) => toast.error(err.message));
  }, [toast]);

  useEffect(load, [load]);

  return (
    <section>
      <div className="page-header">
        <h1>Teams</h1>
        <Can action="createTeam">
          {!creating && (
            <button type="button" className="btn" onClick={() => setCreating(true)}>
              New team
            </button>
          )}
        </Can>
      </div>

      {creating && (
        <CreateTeamForm
          onCancel={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            load();
          }}
        />
      )}

      {teams === null && <p className="muted">Loading…</p>}
      {teams?.length === 0 && (
        <div className="empty-state">You are not on any team yet. An admin can add you to one.</div>
      )}
      {teams?.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Team</th>
              <th>Description</th>
              <th>Members</th>
              <th>Your role</th>
            </tr>
          </thead>
          <tbody>
            {teams.map((team) => (
              <tr key={team._id}>
                <td>
                  <Link to={`/teams/${team._id}`}>{team.name}</Link>
                </td>
                <td className="muted">{team.description || '—'}</td>
                <td>{team.memberCount}</td>
                <td>{team.myRole ? ROLE_LABELS[team.myRole] : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
