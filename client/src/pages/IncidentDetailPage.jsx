import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AssigneePicker from '../components/AssigneePicker';
import { SeverityBadge, StatusBadge } from '../components/Badges';
import { MarkdownView } from '../components/LazyMarkdown';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useTeam } from '../context/TeamContext';
import { deleteIncident, getIncident, updateIncident } from '../api/incidents';
import { can, ROLE_LABELS } from '../utils/permissions';
import { formatDate } from '../utils/incidentLabels';

const sameEmails = (a, b) => a.length === b.length && a.every((email) => b.includes(email));

function AssignForm({ incident, onAssigned }) {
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
        {!sameEmails(picked, current) && (
          <button type="submit" className="btn btn-small" disabled={saving}>
            {saving ? 'Saving…' : 'Save assignees'}
          </button>
        )}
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

export default function IncidentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const { roleFor } = useTeam();
  const [incident, setIncident] = useState(null);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(() => {
    getIncident(id)
      .then(setIncident)
      .catch((err) => {
        if (err.status === 404 || err.status === 400) setNotFound(true);
        else toast.error(err.message);
      });
  }, [id, toast]);

  useEffect(load, [load]);

  if (notFound) {
    return (
      <div className="empty-state">
        Incident not found. <Link to="/incidents">Back to incidents</Link>
      </div>
    );
  }
  if (!incident) return <p className="muted">Loading…</p>;

  const role = roleFor(incident.team._id);
  const context = { user, role, incident };

  const handleDelete = async () => {
    if (!window.confirm(`Delete “${incident.title}” and its whole history? This cannot be undone.`)) return;
    try {
      await deleteIncident(incident._id);
      toast.success('Incident deleted');
      navigate('/incidents', { replace: true });
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <section>
      <p>
        <Link to="/incidents">← Incidents</Link>
      </p>
      <div className="page-header">
        <div>
          <h1>{incident.title}</h1>
          <div className="badge-row">
            <SeverityBadge severity={incident.severity} />
            <StatusBadge status={incident.status} />
            <span className="muted">v{incident.currentVersion}</span>
          </div>
        </div>
        <div className="form-actions">
          {can('editIncident', context) && (
            <Link to={`/incidents/${incident._id}/edit`} className="btn btn-secondary">
              Edit
            </Link>
          )}
          {can('deleteIncident', context) && (
            <button type="button" className="btn btn-danger" onClick={handleDelete}>
              Delete
            </button>
          )}
        </div>
      </div>

      <div className="detail-grid">
        <article className="card">
          <h2>Description</h2>
          <MarkdownView source={incident.description} />
        </article>

        <aside className="card detail-meta">
          <dl>
            <dt>Team</dt>
            <dd>
              {incident.team.name}
              {role && <span className="tag">{ROLE_LABELS[role]}</span>}
            </dd>
            <dt>Service</dt>
            <dd>{incident.service}</dd>
            <dt>Assignees</dt>
            <dd>
              {incident.assignees.length === 0 && 'Unassigned'}
              {incident.assignees.map((a) => (
                <div key={a._id}>
                  {a.name} <span className="muted">{a.email}</span>
                </div>
              ))}
            </dd>
            <dt>Reported by</dt>
            <dd>{incident.createdBy?.name}</dd>
            <dt>Created</dt>
            <dd>{formatDate(incident.createdAt)}</dd>
            <dt>Last updated</dt>
            <dd>{formatDate(incident.updatedAt)}</dd>
          </dl>
          {can('assignIncident', context) && <AssignForm incident={incident} onAssigned={setIncident} />}
        </aside>
      </div>
    </section>
  );
}
