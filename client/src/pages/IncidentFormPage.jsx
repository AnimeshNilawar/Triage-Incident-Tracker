import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AssigneePicker from '../components/AssigneePicker';
import FormField from '../components/FormField';
import { MarkdownEditor } from '../components/LazyMarkdown';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useTeam } from '../context/TeamContext';
import { createIncident, getIncident, updateIncident } from '../api/incidents';
import { listTeams } from '../api/teams';
import { can } from '../utils/permissions';
import { toFieldErrors } from '../utils/formErrors';
import { tidyMarkdown } from '../utils/markdown';
import { SEVERITIES, SEVERITY_LABELS } from '../utils/incidentLabels';

const EMPTY = {
  title: '',
  description: '',
  severity: 'medium',
  service: '',
  team: '',
  assigneeEmails: [],
  message: '',
};

// Checks the server would make anyway, run first for instant feedback.
export function validateIncident(values, { isNew }) {
  const errors = {};
  const title = values.title.trim();
  if (title.length < 3) errors.title = 'Title must be at least 3 characters';
  else if (title.length > 120) errors.title = 'Title must be at most 120 characters';
  if (!values.description.trim()) errors.description = 'Description is required';
  else if (values.description.length > 5000) errors.description = 'Description must be at most 5000 characters';
  if (!values.service.trim()) errors.service = 'Service is required';
  if (isNew && !values.team) errors.team = 'Choose a team';
  return errors;
}

export default function IncidentFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const { currentTeam, roleFor } = useTeam();

  const [values, setValues] = useState(EMPTY);
  const [incident, setIncident] = useState(null);
  const [teams, setTeams] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(!isNew);

  useEffect(() => {
    if (isNew) {
      listTeams()
        .then((all) => {
          const allowed = all.filter((t) => can('createIncident', { user, role: t.myRole }));
          setTeams(allowed);
          const preferred = allowed.find((t) => t._id === currentTeam?._id) ?? allowed[0];
          if (preferred) setValues((v) => ({ ...v, team: v.team || preferred._id }));
        })
        .catch((err) => toast.error(err.message));
      return;
    }
    getIncident(id)
      .then((found) => {
        setIncident(found);
        setValues({
          title: found.title,
          description: found.description,
          severity: found.severity,
          service: found.service,
          team: found.team._id,
          assigneeEmails: found.assignees.map((a) => a.email),
          message: '',
        });
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isNew]);

  const role = values.team ? (isNew ? teams.find((t) => t._id === values.team)?.myRole : roleFor(values.team)) : null;
  const canAssign = can('assignIncident', { user, role });
  // Anyone creating sets the starting severity; changing it later is for leaders.
  const canSetSeverity = isNew || can('changeSeverity', { user, role });

  const setField = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };
  const handleChange = (event) => {
    setField(event.target.name, event.target.value);
    // Assignees picked from one team are not valid on another.
    if (event.target.name === 'team') setField('assigneeEmails', []);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const clientErrors = validateIncident(values, { isNew });
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    const payload = {
      title: values.title,
      description: tidyMarkdown(values.description),
      service: values.service,
    };
    if (canSetSeverity) payload.severity = values.severity;
    if (canAssign) payload.assigneeEmails = values.assigneeEmails;
    if (isNew) {
      payload.team = values.team;
    } else if (values.message.trim()) {
      payload.message = values.message.trim();
    }

    setSaving(true);
    try {
      const saved = isNew ? await createIncident(payload) : await updateIncident(id, payload);
      toast.success(isNew ? 'Incident created' : 'Incident updated');
      navigate(`/incidents/${saved._id}`);
    } catch (err) {
      const fieldErrors = toFieldErrors(err.errors);
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="muted">Loading…</p>;
  if (isNew && teams.length === 0) {
    return (
      <div className="empty-state">
        You need to be a Manager, Team Lead or SDE on a team to report incidents.
      </div>
    );
  }

  return (
    <section>
      <p>
        <Link to={isNew ? '/incidents' : `/incidents/${id}`}>← Back</Link>
      </p>
      <h1>{isNew ? 'New incident' : `Edit: ${incident?.title}`}</h1>
      <form className="card incident-form" onSubmit={handleSubmit} noValidate>
        <FormField label="Title" name="title" value={values.title} onChange={handleChange} error={errors.title} />

        <div className="form-row">
          {isNew ? (
            <div className={`field${errors.team ? ' has-error' : ''}`}>
              <label htmlFor="incident-team">Team</label>
              <select id="incident-team" name="team" value={values.team} onChange={handleChange}>
                {teams.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {errors.team && <span className="field-error">{errors.team}</span>}
            </div>
          ) : (
            <div className="field">
              <label>Team</label>
              <span>{incident?.team.name}</span>
            </div>
          )}

          <div className={`field${errors.severity ? ' has-error' : ''}`}>
            <label htmlFor="incident-severity">Severity</label>
            <select
              id="incident-severity"
              name="severity"
              value={values.severity}
              onChange={handleChange}
              disabled={!canSetSeverity}
            >
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {SEVERITY_LABELS[s]}
                </option>
              ))}
            </select>
            {!canSetSeverity && (
              <span className="field-hint">Only leads can change severity. Ask in a comment.</span>
            )}
            {errors.severity && <span className="field-error">{errors.severity}</span>}
          </div>

          <FormField
            label="Affected service"
            name="service"
            placeholder="e.g. checkout-api"
            value={values.service}
            onChange={handleChange}
            error={errors.service}
          />
        </div>

        {canAssign && values.team && (
          <AssigneePicker
            // Re-mount when the team changes so the member list reloads.
            key={values.team}
            teamId={values.team}
            label="Assignees (optional)"
            selectedEmails={values.assigneeEmails}
            onChange={(emails) => setField('assigneeEmails', emails)}
            error={errors.assigneeEmails}
          />
        )}

        <MarkdownEditor
          label="Description"
          value={values.description}
          onChange={(next) => setField('description', next)}
          error={errors.description}
        />

        {!isNew && (
          <FormField
            label="Change note (optional)"
            name="message"
            placeholder="Why are you changing this?"
            value={values.message}
            onChange={handleChange}
            error={errors.message}
          />
        )}

        <div className="form-actions">
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving…' : isNew ? 'Create incident' : 'Save changes'}
          </button>
        </div>
      </form>
    </section>
  );
}
